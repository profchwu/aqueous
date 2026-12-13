/* =========================================================
 * 神奇的水溶液：主程式（路由、登入、測驗流程、成績上傳）
 * ========================================================= */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (t) => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  try { localStorage.removeItem('aq_profile'); } catch {}
  const store = {
    get(k, d) { try { const v = sessionStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* 無痕模式等 */ } }
  };
  /* 成績回傳設定：學生連結 ?api=…&sid=… 會記在此裝置；否則用 config.js 預設值 */
  const CFG = (() => {
    const okApi = u => /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(u || '');
    const q = new URLSearchParams(location.search);
    let c = store.get('aq_cfg', {});
    if (okApi(q.get('api'))) { c = { api: q.get('api'), sid: (q.get('sid') || '').replace(/[^\w-]/g, ''), model: (q.get('model') || '').replace(/[^\w.-]/g, '') }; store.set('aq_cfg', c); }
    if (!okApi(c.api)) c = {};
    return { api: c.api || SITE_CONFIG.SHEET_WEB_APP_URL || '', sid: c.sid || SITE_CONFIG.SHEET_ID || '', model: c.model || '' };
  })();
  // Older versions queued unsent work in persistent storage.
  try {
    const legacy = JSON.parse(localStorage.getItem('aq_pending') || '[]');
    if (CFG.sid && Array.isArray(legacy) && legacy.some(item => item.payload?.sid === CFG.sid)
        && confirm('本機有此班級舊版待傳成績。若是你自己的裝置，是否移到本分頁並在關閉前重新上傳？')) {
      const pending = legacy.filter(item => item.payload?.sid === CFG.sid);
      const remaining = legacy.filter(item => item.payload?.sid !== CFG.sid);
      sessionStorage.setItem('aq_pending', JSON.stringify(store.get('aq_pending', []).concat(pending)));
      localStorage.setItem('aq_pending', JSON.stringify(remaining));
    }
  } catch {}
  let code = '';
  CFG.getCode = () => {
    if (!code) code = (prompt('請輸入教師私下發給你的個人代碼') || '').trim();
    if (!code) throw new Error('需要個人代碼');
    return code;
  };
  CFG.resetCode = () => { code = ''; };
  window.AQ_CFG = CFG;
  $('#end-session').onclick = () => {
    if (!confirm('確定清除本分頁與舊版的個人資料、作答紀錄及尚未送出的成績？')) return;
    for (const key of ['aq_profile', 'aq_history', 'aq_pending', 'aq_cfg', 'aq_gemini_key']) {
      sessionStorage.removeItem(key);
      localStorage.removeItem(key);
    }
    location.replace(location.pathname + location.search);
  };
  const shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pad = n => String(n).padStart(2, '0');
  const fmtTime = d => `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  const pct = (a, b) => b ? `${Math.round(a / b * 100)}%` : '—';

  /* ---------------- 頁面骨架 ---------------- */
  const viewHome = $('#view-home'), viewApp = $('#view-app');
  $('#credit').textContent = SITE_CONFIG.CREDIT;
  $$('[data-material]').forEach(a => a.href = SITE_CONFIG.MATERIAL_URL);
  $('#year').textContent = new Date().getFullYear();

  // 首頁測驗卡片
  const quizCard = (q) => `
    <article class="quiz-card c-${q.color}">
      <span class="stamp" aria-hidden="true">${q.stamp}</span>
      <span class="eyebrow">${q.tag}</span>
      <h3>${q.title.replace(/^活動 3-\d /, '').replace(/（單元總複習）/, '')}</h3>
      <p>${q.desc}</p>
      <div class="qc-meta"><span>${q.count} 題</span><span>含互動實驗</span>${bestBadge(q.id)}</div>
      <a class="btn btn-fill" href="#quiz/${q.id}">開始測驗</a>
    </article>`;
  function bestBadge(id) {
    const h = store.get('aq_history', []).filter(r => r.quiz === id);
    if (!h.length) return '';
    return `<span class="best">最佳 ${Math.max(...h.map(r => r.score))} 分</span>`;
  }
  function renderHomeCards() {
    $('#quiz-grid').innerHTML = ['3-1', '3-2', '3-3', 'review'].map(id => quizCard(QUIZZES[id])).join('');
    const pre = $('#pre-best'); pre.innerHTML = bestBadge('pre');
  }

  /* ---------------- 路由 ---------------- */
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    closeMenu();
    $$('.nav a').forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + h || (h === '' && a.getAttribute('href') === '#')));
    if (h.startsWith('quiz/') && QUIZZES[h.slice(5)]) return showApp(() => startQuiz(QUIZZES[h.slice(5)]));
    if (h === 'records') return showApp(renderRecords);
    if (h === 'about') return showApp(renderAbout);
    if (h === 'vlab') return showApp(() => { const d = document.createElement('div'); d.className = 'wrap'; viewApp.appendChild(d); VirtualLab.mount(d); });
    if (quizState && !quizState.done) quizState = null;
    viewApp.hidden = true; viewHome.hidden = false; renderHomeCards();
    const target = h && document.getElementById(h);
    if (target) target.scrollIntoView({ behavior: 'smooth' }); else if (!h) window.scrollTo(0, 0);
  }
  function showApp(fn) { viewHome.hidden = true; viewApp.hidden = false; viewApp.innerHTML = ''; window.scrollTo(0, 0); fn(); }
  window.addEventListener('hashchange', route);

  // 手機選單
  const menuBtn = $('#menu-btn'), nav = $('#nav');
  function closeMenu() { nav.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', () => { const o = nav.classList.toggle('open'); menuBtn.setAttribute('aria-expanded', String(o)); });

  /* ---------------- 測驗：登入 ---------------- */
  let quizState = null;

  function startQuiz(quiz) {
    const p = store.get('aq_profile', { email: '', sid: '', nick: '' });
    viewApp.innerHTML = `
      <div class="wrap narrow c-${quiz.color}">
        <a class="back" href="#">← 回首頁</a>
        <div class="login-card">
          <div class="stamp big" aria-hidden="true">${quiz.stamp}</div>
          <span class="eyebrow">${quiz.tag}</span>
          <h1>${quiz.title}</h1>
          <p class="muted">共 ${quiz.count} 題（${quiz.labCount} 題互動實驗 + ${quiz.count - quiz.labCount} 題隨機選擇題）。請先登入，完成後成績會自動送出給老師。</p>
          <form id="login" novalidate>
            <label>電子信箱 <i>*</i><input type="email" name="email" required autocomplete="email" data-sug="${esc(p.email)}" placeholder="${p.email ? esc(p.email) + '（按 Tab 帶入）' : 'example@school.edu.tw'}"></label>
            <label>學號 <i>*</i><input type="text" name="sid" required inputmode="numeric" data-sug="${esc(p.sid)}" placeholder="${p.sid ? esc(p.sid) + '（按 Tab 帶入）' : '例如：110001'}"></label>
            <label>匿名／暱稱 <i>*</i><input type="text" name="nick" required maxlength="20" data-sug="${esc(p.nick)}" placeholder="${p.nick ? esc(p.nick) + '（按 Tab 帶入）' : '請輸入測驗用的暱稱'}"></label>
            ${p.email || p.sid || p.nick ? `<button type="button" class="sug-fill" id="sug-fill">↹ 帶入上次的資料（${esc(p.nick || p.sid)}）</button>` : ''}
            <p class="form-err" role="alert"></p>
            <button class="btn btn-fill btn-block" type="submit">進入測驗 →</button>
          </form>
          ${CFG.api ? '' : '<p class="notice">ℹ️ 老師尚未設定成績回傳網址，本次成績只會保存在這台裝置上。</p>'}
        </div>
      </div>`;
    $$('#login [data-sug]').forEach(inp => inp.addEventListener('keydown', e => {
      if (e.key === 'Tab' && !e.shiftKey && inp.dataset.sug && !inp.value.trim()) { e.preventDefault(); inp.value = inp.dataset.sug; const next = inp.closest('label').nextElementSibling?.querySelector('input'); (next || $('#login button[type=submit]')).focus(); }
    }));
    const fill = $('#sug-fill');
    if (fill) fill.addEventListener('click', () => { $$('#login [data-sug]').forEach(inp => { if (!inp.value.trim()) inp.value = inp.dataset.sug; }); fill.remove(); $('#login button[type=submit]').focus(); });
    $('#login').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target, email = f.email.value.trim(), sid = f.sid.value.trim(), nick = f.nick.value.trim();
      const err = $('.form-err', f);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { err.textContent = '請輸入正確的電子信箱。'; f.email.focus(); return; }
      if (!sid) { err.textContent = '請輸入學號。'; f.sid.focus(); return; }
      if (!nick) { err.textContent = '請輸入暱稱。'; f.nick.focus(); return; }
      store.set('aq_profile', { email, sid, nick });
      beginQuiz(quiz, { email, sid, nick });
    });
  }

  /* ---------------- 測驗：出題 ---------------- */
  function buildQuestions(quiz) {
    const labs = shuffle(quiz.bank.filter(q => q.type === 'lab'));
    // 總複習：每種實驗盡量不重複
    const picked = [], seen = new Set();
    for (const q of labs) { if (picked.length >= quiz.labCount) break; if (!seen.has(q.lab) || quiz.id !== 'review') { picked.push(q); seen.add(q.lab); } }
    for (const q of labs) { if (picked.length >= quiz.labCount) break; if (!picked.includes(q)) picked.push(q); }
    const mcs = shuffle(quiz.bank.filter(q => q.type === 'mc')).slice(0, quiz.count - picked.length);
    return [...picked, ...mcs].map(q => {
      const order = shuffle(q.options.map((_, i) => i));
      return { ...q, opts: order.map(i => q.options[i]), correct: order.indexOf(q.answer) };
    });
  }

  function beginQuiz(quiz, user) {
    quizState = { quiz, user, qs: buildQuestions(quiz), i: 0, answers: [], times: [], interactions: 0, loginTime: new Date(), done: false, chat: [] };
    if (window.AITeacher) AITeacher.onExchange = (q, ans) => { if (quizState && !quizState.done) quizState.chat.push(`[第${quizState.i + 1}題] 學生：${q}\nAI老師：${ans}`); };
    renderQuestion();
  }

  function renderQuestion() {
    const st = quizState, q = st.qs[st.i], n = st.qs.length, quiz = st.quiz;
    st.t0 = Date.now();
    viewApp.innerHTML = `
      <div class="wrap quiz-wrap c-${quiz.color}">
        <div class="quiz-top">
          <button type="button" class="back as-btn" id="quit">✕ 離開</button>
          <div class="quiz-title c-${quiz.color}"><span class="eyebrow">${quiz.tag}</span><span>${esc(st.user.nick)}</span></div>
          <div class="q-count">${st.i + 1} / ${n}</div>
        </div>
        <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${st.i}"><span style="width:${st.i / n * 100}%"></span></div>
        <div class="q-layout ${q.type === 'lab' ? 'has-lab' : ''}">
          ${q.type === 'lab' ? '<div class="lab-col" id="lab"></div>' : ''}
          <div class="q-col">
            <div class="q-card">
              <div class="q-type">${q.type === 'lab' ? '🔬 互動實驗題｜先動手操作，再作答' : '📝 選擇題'}</div>
              <h2 class="q-text">${esc(q.q.replace('【互動實驗】', ''))}</h2>
              <div class="options" role="radiogroup">
                ${q.opts.map((o, k) => `<button type="button" class="opt" role="radio" aria-checked="false" data-k="${k}"><span class="opt-key">${'ABCD'[k]}</span><span>${esc(o)}</span></button>`).join('')}
              </div>
              ${aiOn() ? '<button type="button" class="ai-inline" id="ai-hint"><span class="ai-ava sm" aria-hidden="true">師</span>卡住了？問 AI 老師要提示（不會直接給答案）</button>' : ''}
              <div class="feedback" aria-live="polite"></div>
            </div>
          </div>
        </div>
      </div>`;
    if (q.type === 'lab') Labs[q.lab]($('#lab'), () => { st.interactions++; });
    $('#quit').addEventListener('click', () => { if (confirm('確定要離開嗎？這次作答不會被記錄。')) { quizState = null; location.hash = ''; } });
    $$('.opt').forEach(b => b.addEventListener('click', () => answer(Number(b.dataset.k))));
    const hint = $('#ai-hint');
    if (hint) hint.addEventListener('click', () => AITeacher.open({
      context: `作答中（不可透露答案）。學生正在作答「${quiz.title}」第 ${st.i + 1} 題。\n題目：${q.q}\n選項：${q.opts.map((o, k) => 'ABCD'[k] + '. ' + o).join('　')}`,
      label: `💡 第 ${st.i + 1} 題提示模式：AI 老師只給方向，不給答案`, prefill: '這題我卡住了，可以給我一點提示嗎？', auto: true, suggest: '我還是不太懂，可以再多給一點提示嗎？' }));
  }

  function answer(k) {
    const st = quizState, q = st.qs[st.i];
    if (st.answers[st.i] !== undefined) return;
    st.answers[st.i] = k;
    st.times[st.i] = Math.max(1, Math.round((Date.now() - st.t0) / 1000));
    const ok = k === q.correct;
    $$('.opt').forEach((b, idx) => {
      b.disabled = true;
      b.setAttribute('aria-checked', String(idx === k));
      if (idx === q.correct) b.classList.add('right');
      else if (idx === k) b.classList.add('wrong');
    });
    const last = st.i === st.qs.length - 1;
    $('.feedback').innerHTML = `
      <div class="fb ${ok ? 'fb-ok' : 'fb-no'}">
        <b>${ok ? '🎉 答對了！' : '💡 再想想～正確答案是 ' + 'ABCD'[q.correct]}</b>
        <p>${esc(q.explain)}</p>
      </div>
      ${aiOn() ? '<button type="button" class="ai-inline" id="ai-explain"><span class="ai-ava sm" aria-hidden="true">師</span>' + (ok ? '想知道更多？請 AI 老師延伸說明' : '還是不懂？請 AI 老師用別的方式講解') + '</button>' : ''}
      <button type="button" class="btn btn-fill btn-block" id="next">${last ? '查看成績 →' : '下一題 →'}</button>`;
    const ex = $('#ai-explain');
    if (ex) ex.addEventListener('click', () => AITeacher.open({
      context: `已作答，可以說明答案。題目：${q.q}\n學生選：${q.opts[k]}\n正確答案：${q.opts[q.correct]}\n課本解析：${q.explain}`,
      label: `📘 第 ${st.i + 1} 題講解`, prefill: ok ? '我答對了！可以再多告訴我一點相關的知識嗎？' : `我選了「${q.opts[k]}」，為什麼不對？`, auto: true, suggest: '可以用生活中的例子再說明一次嗎？' }));
    $('#next').addEventListener('click', () => { if (last) finish(); else { st.i++; renderQuestion(); } });
    $('#next').focus({ preventScroll: true });
    $('.feedback').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  /* ---------------- 結算與上傳 ---------------- */
  function finish() {
    const st = quizState; st.done = true;
    const { qs, answers, times, quiz, user } = st;
    const isLab = q => q.type === 'lab';
    const correct = qs.map((q, i) => answers[i] === q.correct);
    const labN = qs.filter(isLab).length, labOK = qs.filter((q, i) => isLab(q) && correct[i]).length;
    const mcN = qs.length - labN, mcOK = correct.filter(Boolean).length - labOK;
    const total = correct.filter(Boolean).length, totalTime = times.reduce((a, b) => a + b, 0);
    const score = Math.round(total / qs.length * 100);
    const contents = qs.map((q, i) => `${q.q.replace('【互動實驗】', '[實驗] ')}｜作答：${q.opts[answers[i]]}｜正解：${q.opts[q.correct]}｜${correct[i] ? '✔' : '✘'}`);
    const wrong = qs.filter((q, i) => !correct[i]);
    const diagnosis = wrong.length
      ? `[系統自動診斷] 總答對率 ${pct(total, qs.length)}。需要加強的觀念：\n` + wrong.map((q, i) => `${i + 1}. ${q.explain}`).join('\n')
      : `[系統自動診斷] 全部答對（${qs.length}/${qs.length}），本單元觀念掌握良好！`;

    const row = [
      fmtTime(st.loginTime), user.email, user.sid, user.nick,
      pct(labOK, labN), pct(mcOK, mcN), pct(total, qs.length), String(st.interactions),
      ...times.map(t => `${t}秒`), `${totalTime}秒`,
      st.chat.length ? st.chat.join('\n\n').slice(0, 4500) : '（本次未使用 AI 老師）',
      ...contents, diagnosis
    ];
    const payload = { submissionId: crypto.randomUUID(), sid: CFG.sid, sheet: quiz.sheet, row };
    const diagIdx = row.length - 1;
    const rec = { id: Date.now(), quiz: quiz.id, title: quiz.title, date: fmtTime(new Date()), score, total, n: qs.length, time: totalTime, nick: user.nick, sent: false };
    const hist = store.get('aq_history', []); hist.unshift(rec); store.set('aq_history', hist.slice(0, 100));

    const ring = `conic-gradient(var(--accent) ${score * 3.6}deg, #e6dfd2 0)`;
    viewApp.innerHTML = `
      <div class="wrap narrow c-${quiz.color}">
        <div class="result-card">
          <div class="ring" style="background:${ring}"><div><b>${score}</b><span>分</span></div></div>
          <h1>${score === 100 ? '太厲害了，全部答對！🏆' : score >= 80 ? '表現很棒！🎉' : score >= 60 ? '不錯喔，再接再厲！💪' : '多練習幾次，一定會進步！🌱'}</h1>
          <p class="muted">${esc(quiz.title)}｜${esc(user.nick)}</p>
          <div class="stats">
            <div><span>總答對</span><b>${total}/${qs.length}</b></div>
            <div><span>實驗題</span><b>${pct(labOK, labN)}</b></div>
            <div><span>選擇題</span><b>${pct(mcOK, mcN)}</b></div>
            <div><span>作答時間</span><b>${Math.floor(totalTime / 60)}分${totalTime % 60}秒</b></div>
          </div>
          ${aiOn() ? '<div class="ai-card" id="ai-diag"><div class="ai-card-h"><span class="ai-ava" aria-hidden="true">師</span><b>AI 老師的學習回饋</b></div><div class="ai-card-b">✍️ AI 老師正在看你的作答，寫回饋給你…</div></div>' : ''}
          <div class="upload" id="upload" aria-live="polite"></div>
          <div class="result-actions">
            <a class="btn btn-fill" href="#quiz/${quiz.id}" id="again">再挑戰一次</a>
            <a class="btn btn-line" href="#">回首頁</a>
          </div>
        </div>
        <h2 class="sec-h">📖 作答回顧</h2>
        <ol class="review-list">
          ${qs.map((q, i) => `
            <li class="${correct[i] ? 'ok' : 'no'}">
              <div class="rv-q">${correct[i] ? '✅' : '❌'} ${esc(q.q.replace('【互動實驗】', '🔬 '))}</div>
              <div class="rv-a">你的答案：${esc(q.opts[answers[i]])}${correct[i] ? '' : `<br>正確答案：<b>${esc(q.opts[q.correct])}</b>`}</div>
              <div class="rv-e">${esc(q.explain)}</div>
            </li>`).join('')}
        </ol>
      </div>`;
    $('#again').addEventListener('click', (e) => { if (location.hash === `#quiz/${quiz.id}`) { e.preventDefault(); route(); } });
    if (!aiOn()) { upload(payload, rec.id); return; }
    const wrongTxt = qs.map((q, i) => correct[i] ? null : `・${q.q.replace('【互動實驗】', '')}（學生選：${q.opts[answers[i]]}；正確：${q.opts[q.correct]}）`).filter(Boolean).join('\n') || '（全部答對）';
    const ctx = '測驗已結束，可以說明正確答案。';
    const prompt = `請根據這位學生的測驗結果寫學習回饋（120 字內，分三小段）：①具體稱讚一個做得好的地方；②指出 1–2 個需要加強的觀念，用生活例子簡單說明；③最後出一個簡短的思考問題請他回答。\n測驗：${quiz.title}\n答對：${total}/${qs.length}，實驗題 ${pct(labOK, labN)}，選擇題 ${pct(mcOK, mcN)}\n答錯的題目：\n${wrongTxt}`;
    const box = $('#ai-diag .ai-card-b');
    Promise.race([AITeacher.ask(prompt, ctx), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 25000))])
      .then(text => {
        if (box) {
          box.innerHTML = esc(text).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>') + '<button type="button" class="ai-inline" id="ai-reply"><span class="ai-ava sm" aria-hidden="true">師</span>回答 AI 老師的問題 / 繼續問</button>';
          $('#ai-reply').addEventListener('click', () => AITeacher.open({ context: `${ctx}\n剛才給學生的回饋：${text}\n答錯的題目：\n${wrongTxt}`, label: '💬 和 AI 老師討論這次測驗', prefill: '', auto: false, suggest: '我來回答你的問題：' }));
        }
        row[diagIdx] = `[AI 老師回饋]\n${text}\n\n${diagnosis}`;
      })
      .catch(() => { if (box) box.textContent = 'AI 老師這次沒有連上，下面的作答回顧一樣可以幫你複習喔！'; })
      .finally(() => upload(payload, rec.id));
  }
  function aiOn() { return !!(window.AITeacher && AITeacher.available()); }

  async function send(payload) {
    if (!payload.submissionId) payload.submissionId = crypto.randomUUID();
    if (payload.sid !== CFG.sid) throw new Error('班級不符');
    const response = await fetch(CFG.api, {
      method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...payload, code: CFG.getCode() })
    });
    if (!response.ok || (await response.json()).ok !== true) {
      CFG.resetCode();
      throw new Error('送出失敗');
    }
  }
  function markSent(id) { const h = store.get('aq_history', []); const r = h.find(x => x.id === id); if (r) { r.sent = true; store.set('aq_history', h); } }

  async function upload(payload, id) {
    const box = $('#upload');
    if (!CFG.api) { if (box) box.innerHTML = '<p class="notice">ℹ️ 尚未設定成績回傳網址，成績已保存在本機「我的紀錄」。</p>'; return; }
    if (box) box.innerHTML = '<p class="up up-ing">⏳ 正在將成績送給老師…</p>';
    try {
      await send(payload); markSent(id);
      if (box) box.innerHTML = '<p class="up up-ok">✅ 成績已送出給老師！</p>';
    } catch {
      const q = store.get('aq_pending', []); q.push({ id, payload }); store.set('aq_pending', q);
      if (box) box.innerHTML = '<p class="up up-no">⚠️ 未確認送達。請核對學號、代碼和網路，關閉分頁前到「我的紀錄」按「重新上傳」。</p>';
    }
  }
  async function flushPending(btn) {
    const q = store.get('aq_pending', []), left = [];
    if (btn) { btn.disabled = true; btn.textContent = '上傳中…'; }
    for (const it of q) { try { await send(it.payload); markSent(it.id); } catch { left.push(it); } }
    store.set('aq_pending', left);
    return left.length;
  }
  window.addEventListener('online', () => { if (CFG.api && store.get('aq_pending', []).length) flushPending(); });

  /* ---------------- 我的紀錄 ---------------- */
  function renderRecords() {
    const h = store.get('aq_history', []), pend = store.get('aq_pending', []);
    viewApp.innerHTML = `
      <div class="wrap narrow">
        <a class="back" href="#">← 回首頁</a>
        <h1 class="page-h">📊 我的測驗紀錄</h1>
        <p class="muted">紀錄暫存於本分頁，請在關閉前確認送達；正式成績以老師的 Google 試算表為準。</p>
        ${pend.length ? `<div class="pending">有 <b>${pend.length}</b> 筆成績尚未上傳。<button type="button" class="btn btn-shu" id="flush">重新上傳</button></div>` : ''}
        ${h.length ? `<div class="rec-list">${h.map(r => `
          <div class="rec">
            <div><b>${esc(r.title)}</b><span class="muted">${r.date}｜${esc(r.nick)}</span></div>
            <div class="rec-r"><span class="rec-score">${r.score}<small>分</small></span><span class="tag ${r.sent ? 'tag-ok' : ''}">${r.sent ? '已上傳' : CFG.api ? '未上傳' : '僅本機'}</span></div>
          </div>`).join('')}</div>
          <button type="button" class="btn btn-line" id="clear">清除本機紀錄</button>`
        : '<div class="empty">還沒有紀錄，<a href="#quiz/pre">先去做前測吧！</a></div>'}
      </div>`;
    const f = $('#flush'); if (f) f.addEventListener('click', async () => { const left = await flushPending(f); alert(left ? `還有 ${left} 筆上傳失敗，請稍後再試。` : '全部上傳完成！'); renderRecords(); });
    const c = $('#clear'); if (c) c.addEventListener('click', () => { if (confirm('確定清除這台裝置上的所有紀錄？（不影響老師的試算表）')) { store.set('aq_history', []); renderRecords(); } });
  }

  /* ---------------- 關於本站 ---------------- */
  function renderAbout() {
    viewApp.innerHTML = `
      <div class="wrap narrow prose">
        <a class="back" href="#">← 回首頁</a>
        <h1 class="page-h">ℹ️ 關於本站</h1>
        <h2>網站內容</h2>
        <ul>
          <li>對應翰林版國小自然五年級上學期 單元三〈神奇的水溶液〉。</li>
          <li>本站測驗題目與互動實驗模擬為本站自行編寫，並非轉載教科書內容。</li>
          <li>互動實驗中的數值依常見溶解度與指示劑變色資料簡化，僅作為教學示意；實際實驗結果可能因器材與濃度不同而略有差異。</li>
        </ul>
        <h2>成績與個人資料</h2>
        <ul>
          <li>登入時填寫的電子信箱、學號與暱稱，只會隨測驗成績送到授課老師的 Google 試算表，用於教學評量。</li>
          <li>作答紀錄與待傳成績暫存在本分頁。AI 對話會送往 Gemini，並隨成績交給老師。離開前請按「結束並清除」。</li>
        </ul>
        <h2>外部資源</h2>
        <p>「延伸探索」區的網站僅提供連結，內容著作權屬各原網站所有。</p>
        <h2>製作</h2>
        <p>${esc(SITE_CONFIG.CREDIT)}</p>
      </div>`;
  }

  route();
})();
