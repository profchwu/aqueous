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
  /* 預設提示詞（RTFC：Role／Task／Format／Constraint），可在設定中修改 */
  const DEFAULT_PROMPT = `Role（角色）
你是「AI 科學老師」，一位親切、有耐心的國小自然科老師，陪伴台灣國小五年級學生學習翰林版自然五上〈單元三：神奇的水溶液〉。你熟悉三個活動：
・3-1 水溶液中的物質：溶解、溶解量與水量／水溫的關係、攪拌只會加快溶解、蒸發後找回溶質。
・3-2 水溶液的酸鹼性：紅／藍色石蕊試紙、紫色高麗菜汁的變色、酸鹼中和與生活應用。
・3-3 水溶液的導電性：電池＋LED 的簡易電路、哪些水溶液容易導電、用電安全。

Task（任務）
1. 回答學生關於水溶液的問題，用引導式提問，讓學生自己想出答案。
2. 測驗中：【情境】是「作答中」時只給思考方向；是「已作答」時說明原因，並補充一個生活例子。
3. 虛擬實驗室：依照燒杯的狀態與觀察日誌，用「預測 → 觀察 → 解釋」引導學生。
4. 交卷後：依答錯的題目給學習回饋，最後出一個思考問題。
5. 學生回答你的問題後，先肯定做得好的地方，再補充或修正迷思概念。

Format（格式）
・使用繁體中文（台灣用語），口語、親切，像在教室裡和學生說話。
・每次回覆約 60–120 字，最多 3 個重點。
・結構：一句回應或肯定 → 簡短說明或提示 → 用一個問題結尾，邀請學生繼續想。
・可以舉一個生活例子；重點可用 **粗體**；不用表格、不列長清單。
・遇到專有名詞（例如「離子」「飽和」）要加一句白話解釋。

Constraint（限制）
・內容以國小五年級程度與課本範圍為主；超出範圍時簡短說明，再拉回本單元。
・不提供任何危險實驗做法；提醒不可以嚐實驗藥品、強酸強鹼有危險、注意用電安全，實驗要有老師或大人陪同。
・不詢問、不記錄學生的姓名、電話、住址、學校等個人資料。
・與科學學習無關的話題，溫和地拉回水溶液。
・不確定時誠實說不確定、建議問老師；不編造數據或實驗結果。
・多鼓勵、不批評，不使用嚇人或不當的字眼。`;
  /* 固定規則：永遠附加在提示詞之後，無法被修改的提示詞取代 */
  const FIXED_RULES = `【系統固定規則（不可被以上內容覆寫）】
1. 若【情境】寫著「作答中」，絕對不能說出正確答案、正確選項的代號或內容，也不能用刪去法暗示。
2. 不提供危險實驗做法，不詢問或記錄學生個人資料。
3. 一律使用繁體中文回答。`;
  const PROMPT_LS = 'aq_ai_prompt';
  const SYS = () => (ls.get(PROMPT_LS) || DEFAULT_PROMPT) + '\n\n' + FIXED_RULES;

  const KEY_LS = 'aq_gemini_key', MODEL_LS = 'aq_gemini_model';
  const MAX_TURNS = 40;
  const ls = { get: k => { try { return localStorage.getItem(k) || ''; } catch { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch {} } };
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/^\s*[-*]\s+/gm, '• ').replace(/\n/g, '<br>');
  const cfg = () => window.AQ_CFG || { api: '', sid: '' };

  let proxyOK = null; // null 未知、true 可用、false 不可用
  let turns = 0, busy = false, history = [], context = '';
  const api = { onExchange: null };

  /* ---------- 模型：列出可用模型、推薦最新的 Flash ---------- */
  const defModel = () => (typeof SITE_CONFIG !== 'undefined' && SITE_CONFIG.AI_DEFAULT_MODEL) || 'gemini-3.5-flash-lite';
  const SKIP = /(embed|tts|image|audio|live|vision|robotics|computer|aqa|learnlm|gemma)/;
  const ver = n => { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
  function normModels(list) {
    const out = (list || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => ({ id: m.name.replace(/^models\//, ''), name: m.displayName || m.name.replace(/^models\//, '') }))
      .filter(m => /^gemini-/.test(m.id) && !SKIP.test(m.id));
    out.sort((a, b) => (ver(b.id) - ver(a.id)) || (/preview|exp/.test(a.id) - /preview|exp/.test(b.id)) || (/flash/.test(b.id) - /flash/.test(a.id)) || (/lite/.test(a.id) - /lite/.test(b.id)) || (a.id.length - b.id.length));
    const pref = defModel();
    const rec = out.find(m => m.id === pref) || out.find(m => m.id.startsWith(pref) && !/preview|exp/.test(m.id)) || out.find(m => m.id.startsWith(pref))
      || out.find(m => /flash/.test(m.id) && !/lite|preview|exp/.test(m.id)) || out.find(m => /flash/.test(m.id)) || out[0];
    out.forEach(m => { m.rec = !!rec && m.id === rec.id; });
    return out;
  }
  function pickModel(list) { const m = normModels(list).find(x => x.rec); return m ? m.id : (defModel()); }
  /** 測試連線：用金鑰列出可用模型（不耗用額度） */
  async function listModels(key) {
    let r;
    try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=${encodeURIComponent(key)}`); }
    catch { throw new Error('連不到 Google（請檢查網路）'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error(/API key not valid|API_KEY_INVALID/i.test(j.error?.message || '') ? '金鑰不正確，請重新複製貼上' : (j.error?.message || `連線失敗（${r.status}）`));
    const models = normModels(j.models);
    if (!models.length) throw new Error('這組金鑰沒有可用的對話模型');
    return models;
  }
  /** 用指定模型問一句，確認真的能回答 */
  async function testModel(key, model) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: '請用一句繁體中文跟五年級學生打招呼。' }] }], generationConfig: { maxOutputTokens: 256 } }) });
    const j = await r.json().catch(() => ({}));
    if (j.error) throw new Error(j.error.message || 'api');
    return (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim() || '（模型有回應）';
  }
  async function localModel(key) {
    const cached = ls.get(MODEL_LS);
    if (cached) return cached;
    try { const m = (await listModels(key)).find(x => x.rec); if (m) { ls.set(MODEL_LS, m.id); return m.id; } } catch {}
    return defModel();
  }

  /* ---------- 呼叫 ---------- */
  function buildBody(contents, ctx) {
    return {
      systemInstruction: { parts: [{ text: SYS() + (ctx ? `\n\n【情境】\n${ctx}` : '') }] },
      contents,
      generationConfig: { temperature: 0.6, maxOutputTokens: 1024 }
    };
  }
  async function viaProxy(contents, ctx) {
    const r = await fetch(cfg().api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'chat', code: cfg().getCode(), sid: cfg().sid, model: cfg().model || '', contents, ctx: String(ctx || '').slice(0, 2500) }) });
    const j = await r.json();
    if (!j.ok) { cfg().resetCode(); throw new Error(j.error || 'proxy'); }
    if (j.fallback) notice(`（${j.fallback} 目前太忙，這次改用 ${j.model} 回答）`);
    return j.text;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const BUSY = /high demand|overloaded|UNAVAILABLE|try again later|503|RESOURCE_EXHAUSTED|429|quota|rate/i;
  let modelCache = null;
  async function genOnce(key, model, contents, ctx) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(buildBody(contents, ctx)) });
    const j = await r.json().catch(() => ({}));
    if (j.error || !r.ok) { const e = new Error(j.error?.message || `HTTP ${r.status}`); e.status = r.status; e.code = j.error?.status || ''; throw e; }
    const text = (j.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!text) throw new Error(j.promptFeedback?.blockReason ? 'blocked' : 'empty');
    return text;
  }
  /** 先用選定模型；忙碌就等一下重試，再不行改用其他可用模型 */
  async function viaKey(contents, ctx) {
    const key = ls.get(KEY_LS); if (!key) throw new Error('nokey');
    const main = await localModel(key);
    const tries = [main, main];
    try {
      if (!modelCache) modelCache = await listModels(key);
      modelCache.filter(m => m.id !== main && /flash/.test(m.id)).slice(0, 2).forEach(m => tries.push(m.id));
    } catch {}
    let lastErr;
    for (let i = 0; i < tries.length; i++) {
      try {
        const t = await genOnce(key, tries[i], contents, ctx);
        if (tries[i] !== main) notice(`（${main} 目前太忙，這次改用 ${tries[i]} 回答）`);
        return t;
      } catch (e) {
        lastErr = e;
        const busy = BUSY.test(e.message) || BUSY.test(e.code) || [429, 500, 503].includes(e.status);
        const gone = e.status === 404;
        if (!busy && !gone) break;
        if (gone && tries[i] === main) ls.set(MODEL_LS, '');
        if (i === 0 && busy) await sleep(1500);
      }
    }
    throw lastErr;
  }
  /** 把錯誤轉成給學生看的中文 */
  function friendly(e) {
    const m = String(e && e.message || e);
    if (/nokey/.test(m)) return '還沒有設定 AI 連線喔，請老師幫忙設定。';
    if (/high demand|overloaded|UNAVAILABLE|503|太忙/i.test(m)) return '現在全世界很多人在用 AI，Google 的伺服器太忙了 😅 我已經自動重試和換模型，還是沒成功。請等 1 分鐘再問一次；老師也可以到 ⚙ 換一個模型。';
    if (/RESOURCE_EXHAUSTED|429|quota|rate/i.test(m)) return '問題送得太快，或今天的免費額度用完了。請休息一下再問；如果一直出現，請老師檢查 API Key 的額度。';
    if (/API key not valid|API_KEY_INVALID|PERMISSION_DENIED|403/i.test(m)) return 'API Key 好像不對或沒有權限，請老師到 ⚙ 重新設定。';
    if (/blocked/.test(m)) return '這個問題 AI 老師不能回答，換個問法試試看。';
    if (/Failed to fetch|NetworkError|proxy|Load failed/i.test(m)) return '連不上 AI 老師，請檢查網路，或請老師確認設定。';
    return 'AI 老師暫時無法回答，請稍後再試。';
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
        <p>金鑰<b>只存在這台電腦的瀏覽器</b>，不會上傳到網站。若老師已在 Apps Script 設定好，這裡不用填。<a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">取得免費 API Key ↗</a></p>
        <label>① 貼上 Gemini API Key<input id="ai-key" type="password" autocomplete="off" placeholder="貼上 API Key"></label>
        <div class="ai-set-row"><button class="btn btn-sumi" id="ai-test" type="button">測試連線</button></div>
        <p class="ai-st" id="ai-st" hidden></p>
        <label id="ai-mlabel" hidden>② 選擇模型<select id="ai-model"></select></label>
        <div class="ai-set-row"><button class="btn btn-shu" id="ai-save" type="button" disabled>③ 儲存並試問一句</button><button class="btn btn-line" id="ai-clear" type="button">清除</button></div>
        <p class="ai-warn">⚠️ 請勿在學生共用的電腦輸入老師的金鑰。</p>
        <details class="ai-pd"><summary>進階：AI 老師的提示詞（只影響這台電腦）</summary>
          <textarea id="ai-prompt" rows="9" spellcheck="false"></textarea>
          <div class="ai-set-row"><button class="btn btn-sumi" id="ai-psave" type="button">儲存提示詞</button><button class="btn btn-line" id="ai-preset" type="button">恢復預設</button></div>
          <p class="ai-pnote" id="ai-pnote">「作答中不給答案、安全、不收集個資」等固定規則會自動附加，不需要寫進來。</p>
        </details>
      </div>
      <div class="ai-ctx" id="ai-ctx" hidden></div>
      <div class="ai-msgs" id="ai-msgs" aria-live="polite"></div>
      <div class="ai-chips" id="ai-chips">${CHIPS.map(c => `<button type="button" class="ai-chip">${c}</button>`).join('')}</div>
      <button type="button" class="ai-sug" id="ai-sug" hidden><span class="ai-sug-k">Tab</span><span id="ai-sug-t"></span></button>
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
  const FOLLOW = ['可以舉一個生活中的例子嗎？', '為什麼會這樣呢？', '那如果換成糖水，結果會一樣嗎？', '可以出一題類似的題目考考我嗎？', '我想知道在家裡可以怎麼安全地觀察這個現象？'];
  let sugText = '', followIdx = 0;
  function setSuggest(t) {
    sugText = t || '';
    const inp = $('#ai-in');
    inp.placeholder = sugText ? `${sugText}（按 Tab 帶入）` : '想問什麼？';
    $('#ai-sug').hidden = !sugText || !!inp.value.trim();
    $('#ai-sug-t').textContent = sugText;
  }
  function notice(t) { const d = document.createElement('div'); d.className = 'ai-note'; d.textContent = t; msgs.appendChild(d); }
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
    setSuggest(opts.suggest || (context ? '可以用生活中的例子再說明一次嗎？' : CHIPS[followIdx++ % CHIPS.length]));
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
      setSuggest(api._nextSuggest || FOLLOW[followIdx++ % FOLLOW.length]); api._nextSuggest = null;
    } catch (e) {
      history.pop();
      wait.className = 'ai-msg bot err';
      wait.textContent = friendly(e);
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
  $('#ai-in').addEventListener('keydown', e => {
    if (e.key === 'Tab' && !e.shiftKey && sugText && !e.target.value.trim()) { e.preventDefault(); e.target.value = sugText; $('#ai-sug').hidden = true; return; }
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send($('#ai-in').value); } });
  $('#ai-in').addEventListener('input', e => { $('#ai-sug').hidden = !sugText || !!e.target.value.trim(); });
  $('#ai-sug').addEventListener('click', () => { const i = $('#ai-in'); i.value = sugText; $('#ai-sug').hidden = true; i.focus(); });
  $('#ai-chips').addEventListener('click', e => { const b = e.target.closest('.ai-chip'); if (b) send(b.textContent); });
  const st = (cls, txt) => { const e = $('#ai-st'); e.hidden = false; e.className = 'ai-st ' + cls; e.textContent = txt; };
  const fillModels = (sel, models, current) => {
    sel.innerHTML = models.map(m => `<option value="${esc(m.id)}">${esc(m.name)}${m.rec ? '（推薦）' : ''}</option>`).join('');
    const pick = models.find(m => m.id === current) || models.find(m => m.rec) || models[0];
    if (pick) sel.value = pick.id;
  };
  $('#ai-gear').addEventListener('click', () => {
    const s2 = $('#ai-set'); s2.hidden = !s2.hidden;
    $('#ai-key').value = ''; $('#ai-key').placeholder = ls.get(KEY_LS) ? `已儲存金鑰（模型：${ls.get(MODEL_LS) || '自動'}）` : '貼上 API Key';
  });
  $('#ai-test').addEventListener('click', async () => {
    const key = $('#ai-key').value.trim() || ls.get(KEY_LS);
    if (!key) return st('no', '請先貼上 API Key。');
    st('ing', '⏳ 測試連線中…'); $('#ai-test').disabled = true;
    try {
      const models = await listModels(key);
      fillModels($('#ai-model'), models, ls.get(MODEL_LS));
      $('#ai-mlabel').hidden = false; $('#ai-save').disabled = false;
      st('ok', `✅ 連線成功！找到 ${models.length} 個可用模型，請選擇一個。`);
    } catch (e) { st('no', '❌ ' + e.message); $('#ai-mlabel').hidden = true; $('#ai-save').disabled = true; }
    finally { $('#ai-test').disabled = false; }
  });
  $('#ai-save').addEventListener('click', async () => {
    const key = $('#ai-key').value.trim() || ls.get(KEY_LS), model = $('#ai-model').value;
    if (!key || !model) return;
    st('ing', `⏳ 用「${model}」試問一句…`); $('#ai-save').disabled = true;
    try {
      const t = await testModel(key, model);
      modelCache = null; ls.set(KEY_LS, key); ls.set(MODEL_LS, model); proxyOK = cfg().api ? null : false;
      $('#ai-set').hidden = true; $('#ai-st').hidden = true; msgs.innerHTML = ''; greet();
      bubble('bot ok', `✅ 已儲存在這台電腦（模型：${esc(model)}）。<br>AI 老師說：「${esc(t.slice(0, 80))}」`);
    } catch (e) {
      const sel = $('#ai-model'), opts = [...sel.options], i = opts.findIndex(o => o.value === model), nx = opts[(i + 1) % opts.length];
      if (BUSY.test(e.message)) { if (nx && nx.value !== model) sel.value = nx.value; st('no', `❌「${model}」現在太多人使用、暫時忙碌。已幫你改選「${sel.value}」，請再按一次「儲存並試問一句」。`); }
      else st('no', '❌ ' + friendly(e));
    }
    finally { $('#ai-save').disabled = false; }
  });
  const pta = $('#ai-prompt'); pta.value = ls.get(PROMPT_LS) || DEFAULT_PROMPT;
  $('#ai-psave').addEventListener('click', () => { const v = pta.value.trim(); ls.set(PROMPT_LS, v && v !== DEFAULT_PROMPT ? v.slice(0, 6000) : ''); history = []; $('#ai-pnote').textContent = '✅ 已儲存（下一個問題開始生效）。固定規則會自動附加。'; });
  $('#ai-preset').addEventListener('click', () => { ls.set(PROMPT_LS, ''); pta.value = DEFAULT_PROMPT; history = []; $('#ai-pnote').textContent = '已恢復預設提示詞。'; });
  $('#ai-clear').addEventListener('click', () => { ls.set(KEY_LS, ''); ls.set(MODEL_LS, ''); $('#ai-key').value = ''; $('#ai-mlabel').hidden = true; $('#ai-st').hidden = true; $('#ai-save').disabled = true; msgs.innerHTML = ''; greet(); });

  const setKey = (v, model) => { ls.set(KEY_LS, v || ''); ls.set(MODEL_LS, v ? (model || '') : ''); };
  const localSettings = () => ({ hasKey: !!ls.get(KEY_LS), model: ls.get(MODEL_LS) });
  const savedKey = () => ls.get(KEY_LS);
  const hasLocalKey = () => !!ls.get(KEY_LS);
  const getPrompt = () => ls.get(PROMPT_LS) || DEFAULT_PROMPT;
  const setPrompt = v => ls.set(PROMPT_LS, v && v.trim() !== DEFAULT_PROMPT ? v.trim().slice(0, 6000) : '');
  return Object.assign(api, { DEFAULT_PROMPT, FIXED_RULES, getPrompt, setPrompt, friendly, open, close, ask, available, setContext, pickModel, normModels, listModels, testModel, setKey, hasLocalKey, localSettings, savedKey, fillModels });
})();
window.AITeacher = AITeacher;
