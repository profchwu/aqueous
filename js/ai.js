/* =========================================================
 * AI 科學老師（Gemini）
 * 連線方式（依序嘗試）：
 *  1. 透過老師的 Apps Script 代理（建議）：API Key 存在 Apps Script「指令碼屬性」
 *     GEMINI_API_KEY，學生看不到金鑰。
 *  2. 此裝置的 API Key：在對話視窗 ⚙ 或教師設定頁輸入，只存在這台瀏覽器。
 * 對外介面：
 *  AITeacher.open({ prefill, context, auto })   開啟對話（可帶情境並自動送出）
 *  AITeacher.ask(text, context)                 單次問答（不顯示），回傳文字
 *  AITeacher.available()                        是否已設定可用
 *  AITeacher.onExchange = fn(q, a)              每次一問一答後呼叫（測驗紀錄用）
 * ========================================================= */
const AITeacher = (() => {
  const SYS = `你是「AI 科學老師」，陪伴台灣國小五年級學生學習翰林版自然五上〈神奇的水溶液〉（溶解、酸鹼性、導電性）。
規則：
1. 一律使用繁體中文（台灣用語），語氣親切、鼓勵，像有耐心的自然老師。
2. 回答簡短：最多約 120 字，或 3 個重點，可舉一個生活例子。不要長篇大論。
3. 引導式教學：多用提問帶學生思考（例如「你覺得為什麼？」「如果水溫變高會怎樣？」），學生回答後再肯定並補充。
4. 若【情境】寫著「作答中」，絕對不能說出正確答案、正確選項的代號或內容，也不能用刪去法暗示；只能提示思考方向或相關概念。
5. 安全第一：不提供危險實驗做法；提醒不可以嚐實驗藥品、強酸強鹼有危險、注意用電安全，實驗要在老師或大人陪同下進行。
6. 不詢問、不記錄學生的姓名、電話、住址等個人資料。
7. 與本單元或科學學習無關的問題，溫和地把話題拉回水溶液。
8. 不確定的事要誠實說不確定，並建議問自己的老師。`;

  const KEY_LS = 'aq_gemini_key', MODEL_LS = 'aq_gemini_model';
  const MAX_TURNS = 40;
  const ls = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} } };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/\n/g, '<br>');
  const cfg = () => window.AQ_CFG || { api: '', sid: '' };

  let proxyOK = null; // null 未知、true 可用、false 不可用
  let turns = 0, busy = false, history = [], context = '';
  const api = { onExchange: null };

  /* ---------- 模型選擇：挑最新的 Flash ---------- */
  function pickModel(list) {
    const ok = list.filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(n => /^gemini-/.test(n) && /flash/.test(n) && !/(lite|image|tts|audio|live|embed|vision|8b|exp|robotics|computer)/.test(n));
    const ver = n => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
    ok.sort((a, b) => (ver(b) - ver(a)) || (/preview/.test(a) - /preview/.test(b)) || (a.length - b.length));
    return ok[0] || 'gemini-flash-latest';
  }
  async function localModel(key) {
    const cached = ls.get(MODEL_LS);
    if (cached) return cached;
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`);
      const j = await r.json();
      if (j.models) { const m = pickModel(j.models); ls.set(MODEL_LS, m); return m; }
    } catch {}
    return 'gemini-flash-latest';
  }

  /* ---------- 呼叫 ---------- */
  function buildBody(contents, ctx) {
    return {
      systemInstruction: { parts: [{ text: SYS + (ctx ? `\n\n【情境】\n${ctx}` : '') }] },
      contents,
      generationConfig: { temperature: 0.6, maxOutputTokens: 1024 }
    };
  }
  async function viaProxy(contents, ctx) {
    const r = await fetch(cfg().api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'chat', contents, ctx: String(ctx || '').slice(0, 2500) }) });
    const j = await r.json();
    if (!j.ok) throw new Error(j.error || 'proxy');
    return j.text;
  }
  async function viaKey(contents, ctx, retry = true) {
    const key = ls.get(KEY_LS); if (!key) throw new Error('nokey');
    const model = await localModel(key);
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildBody(contents, ctx)) });
    const j = await r.json();
    if (j.error) { if (retry && r.status === 404) { ls.set(MODEL_LS, ''); return viaKey(contents, ctx, false); } throw new Error(j.error.message || 'api'); }
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!text) throw new Error(j.promptFeedback?.blockReason ? '這個問題 AI 老師不能回答，換個問法試試。' : 'empty');
    return text;
  }
  async function call(contents, ctx) {
    if (cfg().api && proxyOK !== false) {
      try { const t = await viaProxy(contents, ctx); proxyOK = true; return t; }
      catch (e) { if (!ls.get(KEY_LS)) throw e; proxyOK = false; }
    }
    return viaKey(contents, ctx);
  }
  const available = () => !!(cfg().api || ls.get(KEY_LS));

  /* ---------- 介面 ---------- */
  const CHIPS = ['為什麼糖水不能導電？', '怎麼知道水裡溶了東西？', '酸鹼中和是什麼？', '攪拌能讓溶解量變多嗎？'];
  const el = document.createElement('div');
  el.innerHTML = `
    <button class="ai-fab" id="ai-fab" type="button" aria-haspopup="dialog" aria-controls="ai-panel">
      <span class="ai-ava" aria-hidden="true">師</span><span class="ai-fab-t">AI 科學老師</span>
    </button>
    <section class="ai-panel" id="ai-panel" role="dialog" aria-label="AI 科學老師對話" hidden>
      <header class="ai-head">
        <span class="ai-ava big" aria-hidden="true">師</span>
        <div><b>AI 科學老師</b><small id="ai-status">陪你一起想，不直接給答案</small></div>
        <button class="ai-icon" id="ai-gear" type="button" aria-label="設定">⚙</button>
        <button class="ai-icon" id="ai-close" type="button" aria-label="關閉">✕</button>
      </header>
      <div class="ai-set" id="ai-set" hidden>
        <p>貼上 Gemini API Key 後按「儲存」，金鑰<b>只存在這台電腦的瀏覽器</b>，不會上傳到網站。若老師已在 Apps Script 設定好，這裡不用填。<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">取得免費 API Key ↗</a></p>
        <label>Gemini API Key<input id="ai-key" type="password" autocomplete="off" placeholder="貼上 API Key（只存在這台裝置）"></label>
        <div class="ai-set-row"><button class="btn btn-sumi" id="ai-save" type="button">儲存</button><button class="btn btn-line" id="ai-clear" type="button">清除</button></div>
        <p class="ai-warn">⚠️ 請勿在學生共用的電腦輸入老師的金鑰。</p>
      </div>
      <div class="ai-ctx" id="ai-ctx" hidden></div>
      <div class="ai-msgs" id="ai-msgs" aria-live="polite"></div>
      <div class="ai-chips" id="ai-chips">${CHIPS.map(c => `<button type="button" class="ai-chip">${c}</button>`).join('')}</div>
      <form class="ai-form" id="ai-form">
        <textarea id="ai-in" rows="1" maxlength="200" placeholder="想問什麼？例如：為什麼食鹽水會導電？" aria-label="輸入問題"></textarea>
        <button class="btn btn-shu" type="submit" id="ai-send">送出</button>
      </form>
    </section>`;
  document.body.appendChild(el);
  const $ = s => el.querySelector(s);
  const panel = $('#ai-panel'), msgs = $('#ai-msgs');

  function bubble(role, html) {
    const d = document.createElement('div'); d.className = 'ai-msg ' + role; d.innerHTML = html;
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight; return d;
  }
  function greet() {
    if (msgs.childElementCount) return;
    bubble('bot', available()
      ? '嗨！我是 AI 科學老師 🧪 關於溶解、酸鹼、導電，有任何問題都可以問我。我會先陪你想一想喔！'
      : '嗨！我是 AI 科學老師。還沒有設定連線：請在上方貼上 <b>Gemini API Key</b> 按「儲存」（只存在這台電腦），或請老師到「教師設定」頁設定。');
    if (!available()) $('#ai-set').hidden = false;
  }
  function setContext(ctx, label) {
    context = ctx || '';
    const box = $('#ai-ctx');
    if (label) { box.hidden = false; box.textContent = label; } else box.hidden = true;
  }
  function open(opts = {}) {
    panel.hidden = false; document.body.classList.add('ai-open');
    if (opts.context !== undefined) { setContext(opts.context, opts.label); history = []; msgs.innerHTML = ''; }
    else if (context) { setContext('', ''); history = []; msgs.innerHTML = ''; }
    greet();
    if (opts.prefill && opts.auto) send(opts.prefill);
    else if (opts.prefill) $('#ai-in').value = opts.prefill;
    setTimeout(() => $('#ai-in').focus({ preventScroll: true }), 50);
  }
  function close() { panel.hidden = true; document.body.classList.remove('ai-open'); $('#ai-fab').focus({ preventScroll: true }); }

  async function send(text) {
    text = String(text || '').trim().slice(0, 200);
    if (!text || busy) return;
    if (!available()) { greet(); bubble('bot', '還沒有設定 AI 連線喔，請老師幫忙設定。'); return; }
    if (turns >= MAX_TURNS) { bubble('bot', '今天問了好多問題，休息一下！剩下的可以問問你的自然老師喔。'); return; }
    turns++; busy = true; $('#ai-send').disabled = true;
    bubble('me', esc(text)); $('#ai-in').value = '';
    const wait = bubble('bot typing', '<span></span><span></span><span></span>');
    history.push({ role: 'user', parts: [{ text }] });
    try {
      const ans = await call(history.slice(-12), context);
      history.push({ role: 'model', parts: [{ text: ans }] });
      wait.className = 'ai-msg bot'; wait.innerHTML = md(ans);
      if (api.onExchange) api.onExchange(text, ans);
    } catch (e) {
      history.pop();
      wait.className = 'ai-msg bot err';
      wait.textContent = /nokey|proxy|Failed to fetch|NetworkError/i.test(String(e.message)) ? '連不上 AI 老師，請檢查網路或請老師確認設定。' : `AI 老師暫時無法回答：${String(e.message).slice(0, 80)}`;
    } finally { busy = false; $('#ai-send').disabled = false; msgs.scrollTop = msgs.scrollHeight; }
  }

  async function ask(text, ctx) {
    if (!available()) throw new Error('nokey');
    return call([{ role: 'user', parts: [{ text }] }], ctx);
  }

  $('#ai-fab').addEventListener('click', () => (panel.hidden ? open() : close()));
  $('#ai-close').addEventListener('click', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) close(); });
  $('#ai-form').addEventListener('submit', e => { e.preventDefault(); send($('#ai-in').value); });
  $('#ai-in').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send($('#ai-in').value); } });
  $('#ai-chips').addEventListener('click', e => { const b = e.target.closest('.ai-chip'); if (b) send(b.textContent); });
  $('#ai-gear').addEventListener('click', () => { const s = $('#ai-set'); s.hidden = !s.hidden; $('#ai-key').value = ls.get(KEY_LS) ? '••••••••' : ''; });
  $('#ai-save').addEventListener('click', async () => {
    const v = $('#ai-key').value.trim();
    if (v && !/^•+$/.test(v)) { ls.set(KEY_LS, v); ls.set(MODEL_LS, ''); proxyOK = cfg().api ? null : false; }
    if (!ls.get(KEY_LS)) return;
    $('#ai-set').hidden = true; msgs.innerHTML = ''; greet();
    const t = bubble('bot typing', '<span></span><span></span><span></span>');
    try { await viaKey([{ role: 'user', parts: [{ text: '請用一句話跟五年級學生打招呼。' }] }], ''); t.className = 'ai-msg bot ok'; t.textContent = `✅ 金鑰可以使用（模型：${ls.get(MODEL_LS) || '自動'}），已存在這台電腦。`; }
    catch (e) { t.className = 'ai-msg bot err'; t.textContent = '❌ 這組金鑰無法使用：' + String(e.message).slice(0, 80); $('#ai-set').hidden = false; }
  });
  $('#ai-clear').addEventListener('click', () => { ls.set(KEY_LS, ''); ls.set(MODEL_LS, ''); $('#ai-key').value = ''; msgs.innerHTML = ''; greet(); });

  const setKey = v => { ls.set(KEY_LS, v || ''); ls.set(MODEL_LS, ''); };
  const hasLocalKey = () => !!ls.get(KEY_LS);
  const testKey = () => viaKey([{ role: 'user', parts: [{ text: '請用一句話跟五年級學生打招呼。' }] }], '').then(t => ({ text: t, model: ls.get(MODEL_LS) }));
  return Object.assign(api, { open, close, ask, available, setContext, pickModel, setKey, hasLocalKey, testKey });
})();
window.AITeacher = AITeacher;
