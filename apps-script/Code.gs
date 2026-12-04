/**
 * 神奇的水溶液：測驗成績回傳 Google 試算表（可指定任一試算表）
 * ------------------------------------------------------------
 * 只需安裝一次（約 3 分鐘）：
 *  1. 到 https://script.google.com 按「新專案」
 *  2. 刪除預設內容，貼上本檔全部程式碼，按 💾 儲存（專案名稱可取「水溶液成績回傳」）
 *  3. 右上角「部署」→「新增部署作業」→ 齒輪選「網頁應用程式」
 *       執行身分：我
 *       誰可以存取：所有人
 *     → 部署 → 依指示授權 → 複製「網頁應用程式網址」（.../exec）
 *  4. 打開網站的「教師設定」頁（setup.html），貼上這個網址與想儲存的試算表網址，
 *     按「測試連線」→「產生學生連結」。
 *
 * （選用）AI 科學老師：左側齒輪「專案設定」→ 最下方「指令碼屬性」→ 新增
 *     屬性 GEMINI_API_KEY，值貼上 Gemini API Key（https://aistudio.google.com/apikey）
 *   預設模型為 gemini-3.5-flash-lite（清單中沒有時自動選最新的 Flash）；可另設 GEMINI_MODEL 指定。
 *   金鑰只存在 Apps Script，學生與網站原始碼都看不到。
 *
 * 之後換別的試算表，只要在教師設定頁換網址，不必重新部署。
 * 試算表必須是「你（部署者）有編輯權」的檔案；缺少的分頁會自動建立並加上標題列。
 * 修改本程式後：部署 → 管理部署作業 → 編輯 → 版本選「新版本」，網址不變。
 */

const ALLOWED = {
  '前測': 10,
  '3-1水溶液中的物質': 5,
  '3-2水溶液的酸鹼性': 5,
  '3-3水溶液的導電性': 5,
  '神奇的水溶液': 10
};
/** AI 老師預設模型（可在指令碼屬性 GEMINI_MODEL 改成其他模型） */
const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

function headersFor(n) {
  const h = ['登入時間', '電子信箱', '學號', '使用者暱稱', '實驗互動題答對率', '選擇題答對率', '總答對率', '實驗互動次數'];
  for (let i = 0; i < n; i++) h.push('第' + NUM[i] + '題作答時間');
  h.push('總計作答時間', 'AI教學聊天室');
  for (let i = 0; i < n; i++) h.push('第' + NUM[i] + '題作答內容');
  h.push('AI學習診斷報告');
  return h;
}

function openBook_(sid) {
  if (sid) return SpreadsheetApp.openById(String(sid).replace(/[^A-Za-z0-9_-]/g, ''));
  const active = SpreadsheetApp.getActiveSpreadsheet(); // 綁定在試算表內時可不指定
  if (!active) throw new Error('沒有指定試算表');
  return active;
}

function ensureSheet_(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(headersFor(ALLOWED[name]));
    sh.setFrozenRows(1);
  }
  return sh;
}

/** 測試連線：GET ?action=ping&sid=試算表ID，回傳試算表名稱，並建立缺少的分頁 */
function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'aiping') return out_({ ok: true, ai: !!geminiKey_() });
  if (p.action === 'models') {
    const key = geminiKey_();
    if (!key) return out_({ ok: false, error: '尚未設定 GEMINI_API_KEY（專案設定 → 指令碼屬性）' });
    try { CacheService.getScriptCache().remove('gemini_models'); return out_({ ok: true, models: listModels_(key) }); }
    catch (err) { return out_({ ok: false, error: String(err.message || err) }); }
  }
  if (p.action !== 'ping') return out_({ ok: true, service: '神奇的水溶液 成績回傳' });
  try {
    const ss = openBook_(p.sid);
    Object.keys(ALLOWED).forEach(function (n) { ensureSheet_(ss, n); });
    return out_({ ok: true, name: ss.getName(), url: ss.getUrl(), tabs: Object.keys(ALLOWED), ai: !!geminiKey_() });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

/* ================= AI 科學老師（Gemini 代理） ================= */
const AI_SYS = [
  '你是「AI 科學老師」，陪伴台灣國小五年級學生學習翰林版自然五上〈神奇的水溶液〉（溶解、酸鹼性、導電性）。',
  '規則：',
  '1. 一律使用繁體中文（台灣用語），語氣親切、鼓勵，像有耐心的自然老師。',
  '2. 回答簡短：最多約 120 字，或 3 個重點，可舉一個生活例子。',
  '3. 引導式教學：多用提問帶學生思考，學生回答後再肯定並補充。',
  '4. 若【情境】寫著「作答中」，絕對不能說出正確答案、正確選項的代號或內容，也不能用刪去法暗示；只能提示思考方向。',
  '5. 安全第一：不提供危險實驗做法；提醒不可以嚐實驗藥品、強酸強鹼有危險、注意用電安全，實驗要在老師或大人陪同下進行。',
  '6. 不詢問、不記錄學生的姓名、電話、住址等個人資料。',
  '7. 與本單元或科學學習無關的問題，溫和地把話題拉回水溶液。',
  '8. 不確定的事要誠實說不確定，並建議問自己的老師。'
].join('\n');

function geminiKey_() { return PropertiesService.getScriptProperties().getProperty('GEMINI_API_KEY') || ''; }

/** 列出這組金鑰可用的對話模型（快取 6 小時），第一個推薦 */
function listModels_(key) {
  const cache = CacheService.getScriptCache(), c = cache.get('gemini_models');
  if (c) return JSON.parse(c);
  const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=' + encodeURIComponent(key), { muteHttpExceptions: true });
  const j = JSON.parse(r.getContentText());
  if (j.error) throw new Error(j.error.message || '無法列出模型');
  const ver = function (n) { const m = n.match(/gemini-(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
  const list = (j.models || [])
    .filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0; })
    .map(function (m) { return { id: m.name.replace(/^models\//, ''), name: m.displayName || m.name }; })
    .filter(function (m) { return /^gemini-/.test(m.id) && !/(embed|tts|image|audio|live|vision|robotics|computer|aqa|learnlm|gemma)/.test(m.id); });
  list.sort(function (a, b) {
    return (ver(b.id) - ver(a.id)) || (/preview|exp/.test(a.id) - /preview|exp/.test(b.id)) || (/flash/.test(b.id) - /flash/.test(a.id)) || (/lite/.test(a.id) - /lite/.test(b.id)) || (a.id.length - b.id.length);
  });
  const pref = DEFAULT_MODEL;
  const rec = list.filter(function (m) { return m.id === pref; })[0]
    || list.filter(function (m) { return m.id.indexOf(pref) === 0 && !/preview|exp/.test(m.id); })[0]
    || list.filter(function (m) { return /flash/.test(m.id) && !/lite|preview|exp/.test(m.id); })[0] || list[0];
  list.forEach(function (m) { m.rec = !!rec && m.id === rec.id; });
  cache.put('gemini_models', JSON.stringify(list), 21600);
  return list;
}

function geminiModel_(key) {
  const fixed = PropertiesService.getScriptProperties().getProperty('GEMINI_MODEL');
  if (fixed) return fixed;
  try { const rec = listModels_(key).filter(function (m) { return m.rec; })[0]; if (rec) return rec.id; } catch (err) {}
  return DEFAULT_MODEL;
}

function chat_(data) {
  const key = geminiKey_();
  if (!key) return { ok: false, error: 'AI 老師尚未設定（缺 GEMINI_API_KEY）' };
  // 簡易流量限制：每分鐘最多 60 次
  const cache = CacheService.getScriptCache(), slot = 'rate_' + Math.floor(Date.now() / 60000);
  const used = Number(cache.get(slot) || 0);
  if (used >= 60) return { ok: false, error: '現在問的人太多了，請過一分鐘再試。' };
  cache.put(slot, String(used + 1), 120);

  const contents = (Array.isArray(data.contents) ? data.contents : []).slice(-12).map(function (c) {
    return { role: c.role === 'model' ? 'model' : 'user', parts: [{ text: String((c.parts && c.parts[0] && c.parts[0].text) || '').slice(0, 1500) }] };
  }).filter(function (c) { return c.parts[0].text; });
  if (!contents.length) return { ok: false, error: 'empty' };
  const ctx = String(data.ctx || '').slice(0, 2500);
  const body = {
    systemInstruction: { parts: [{ text: AI_SYS + (ctx ? '\n\n【情境】\n' + ctx : '') }] },
    contents: contents,
    generationConfig: { temperature: 0.6, maxOutputTokens: 1024 }
  };
  // 模型：老師在學生連結指定的 → 指令碼屬性 GEMINI_MODEL → 推薦模型；忙碌時改用其他 Flash
  let list = [];
  try { list = listModels_(key); } catch (err) {}
  const ids = list.map(function (m) { return m.id; });
  const main = (data.model && ids.indexOf(data.model) >= 0) ? data.model : geminiModel_(key);
  const tries = [main, main].concat(ids.filter(function (id) { return id !== main && /flash/.test(id); }).slice(0, 2));
  let model = main, j = null, lastErr = '';
  for (let i = 0; i < tries.length; i++) {
    model = tries[i];
    const r = UrlFetchApp.fetch('https://generativelanguage.googleapis.com/v1beta/models/' + model + ':generateContent?key=' + encodeURIComponent(key),
      { method: 'post', contentType: 'application/json', payload: JSON.stringify(body), muteHttpExceptions: true });
    const code = r.getResponseCode();
    j = JSON.parse(r.getContentText());
    if (!j.error && code === 200) break;
    lastErr = (j.error && (j.error.status + ' ' + j.error.message)) || ('HTTP ' + code);
    const busy = [429, 500, 503].indexOf(code) >= 0 || /high demand|overloaded|UNAVAILABLE|RESOURCE_EXHAUSTED/i.test(lastErr);
    if (code === 404) CacheService.getScriptCache().remove('gemini_models');
    if (!busy && code !== 404) break;
    if (i === 0 && busy) Utilities.sleep(1500);
    j = null;
  }
  if (!j || j.error) return { ok: false, error: lastErr || 'Gemini 錯誤' };
  const parts = (j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts) || [];
  const text = parts.map(function (p) { return p.text || ''; }).join('').trim();
  if (!text) return { ok: false, error: 'blocked' };
  return { ok: true, text: text, model: model, fallback: model !== main ? main : '' };
}

/** 寫入成績：POST JSON { sid, sheet, row }；AI 對話：POST JSON { action: 'chat', contents, ctx } */
function doPost(e) {
  let data;
  try { data = JSON.parse(e.postData.contents); } catch (err) { return out_({ ok: false, error: 'bad json' }); }
  if (data.action === 'chat') {
    try { return out_(chat_(data)); } catch (err) { return out_({ ok: false, error: String(err) }); }
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const n = ALLOWED[data.sheet];
    if (!n) return out_({ ok: false, error: 'unknown sheet' });
    if (!Array.isArray(data.row) || data.row.length !== headersFor(n).length) return out_({ ok: false, error: 'bad row length' });
    const row = data.row.map(function (v) {
      let s = String(v == null ? '' : v).slice(0, 5000);
      if (/^[=+\-@]/.test(s)) s = "'" + s; // 避免被當成公式
      return s;
    });
    ensureSheet_(openBook_(data.sid), data.sheet).appendRow(row);
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
