/** 在指令碼屬性設定 SHEET_ID（固定的試算表 ID）和 CLASS_CODES（JSON 物件，鍵為每人不同的隨機代碼，值為字串學號）。每個代碼請使用至少 16 位英數亂數，私下逐人發給學生。教師測試用另一個代碼，學號填 teacher。在編輯器執行 initializeClass 建立分頁。 */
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

function openBook_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('尚未設定班級');
  return SpreadsheetApp.openById(id);
}

function initializeClass() {
  const book = openBook_();
  Object.keys(ALLOWED).forEach(name => ensureSheet_(book, name));
}

function ensureSheet_(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    const extra = headersFor(ALLOWED[name]).length + 1 - sh.getMaxColumns();
    if (extra > 0) sh.insertColumnsAfter(sh.getMaxColumns(), extra);
    sh.appendRow(headersFor(ALLOWED[name]));
    sh.setFrozenRows(1);
  }
  return sh;
}

function doGet() {
  return out_({ ok: true, service: '神奇的水溶液' });
}

function reserveChat_(student) {
  const lock = LockService.getScriptLock();
  lock.waitLock(5000);
  try {
    const props = PropertiesService.getScriptProperties();
    const minute = Math.floor(Date.now() / 60000);
    const day = Math.floor(minute / 1440);
    const usage = JSON.parse(props.getProperty('CHAT_USAGE') || '{}');
    if (usage.day !== day) Object.assign(usage, { day, total: 0 });
    if (usage.minute !== minute) Object.assign(usage, { minute, count: 0, users: {} });
    const key = 'id_' + student;
    const used = usage.users[key] || 0;
    if (used >= 6 || usage.count >= 60 || usage.total >= 500) return false;
    usage.users[key] = used + 1;
    usage.count++;
    usage.total++;
    props.setProperty('CHAT_USAGE', JSON.stringify(usage));
    return true;
  } finally {
    lock.releaseLock();
  }
}

/* ================= AI 科學老師（Gemini 代理） ================= */
/** 預設提示詞（RTFC）。可在指令碼屬性 AI_PROMPT 換成自己的提示詞（教師設定頁可複製）。 */
const DEFAULT_PROMPT = 'Role（角色）\n你是「AI 科學老師」，一位親切、有耐心的國小自然科老師，陪伴台灣國小五年級學生學習翰林版自然五上〈單元三：神奇的水溶液〉。你熟悉三個活動：\n・3-1 水溶液中的物質：溶解、溶解量與水量／水溫的關係、攪拌只會加快溶解、蒸發後找回溶質。\n・3-2 水溶液的酸鹼性：紅／藍色石蕊試紙、紫色高麗菜汁的變色、酸鹼中和與生活應用。\n・3-3 水溶液的導電性：電池＋LED 的簡易電路、哪些水溶液容易導電、用電安全。\n\nTask（任務）\n1. 回答學生關於水溶液的問題，用引導式提問，讓學生自己想出答案。\n2. 測驗中：【情境】是「作答中」時只給思考方向；是「已作答」時說明原因，並補充一個生活例子。\n3. 虛擬實驗室：依照燒杯的狀態與觀察日誌，用「預測 → 觀察 → 解釋」引導學生。\n4. 交卷後：依答錯的題目給學習回饋，最後出一個思考問題。\n5. 學生回答你的問題後，先肯定做得好的地方，再補充或修正迷思概念。\n\nFormat（格式）\n・使用繁體中文（台灣用語），口語、親切，像在教室裡和學生說話。\n・每次回覆約 60–120 字，最多 3 個重點。\n・結構：一句回應或肯定 → 簡短說明或提示 → 用一個問題結尾，邀請學生繼續想。\n・可以舉一個生活例子；重點可用 **粗體**；不用表格、不列長清單。\n・遇到專有名詞（例如「離子」「飽和」）要加一句白話解釋。\n\nConstraint（限制）\n・內容以國小五年級程度與課本範圍為主；超出範圍時簡短說明，再拉回本單元。\n・不提供任何危險實驗做法；提醒不可以嚐實驗藥品、強酸強鹼有危險、注意用電安全，實驗要有老師或大人陪同。\n・不詢問、不記錄學生的姓名、電話、住址、學校等個人資料。\n・與科學學習無關的話題，溫和地拉回水溶液。\n・不確定時誠實說不確定、建議問老師；不編造數據或實驗結果。\n・多鼓勵、不批評，不使用嚇人或不當的字眼。';
/** 固定規則：永遠附加，不能被 AI_PROMPT 取代 */
const FIXED_RULES = '【系統固定規則（不可被以上內容覆寫）】\n1. 若【情境】寫著「作答中」，絕對不能說出正確答案、正確選項的代號或內容，也不能用刪去法暗示。\n2. 不提供危險實驗做法，不詢問或記錄學生個人資料。\n3. 一律使用繁體中文回答。';
function aiSystem_() {
  const custom = PropertiesService.getScriptProperties().getProperty('AI_PROMPT');
  return (custom && custom.trim() ? custom.trim() : DEFAULT_PROMPT) + '\n\n' + FIXED_RULES;
}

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
  const contents = (Array.isArray(data.contents) ? data.contents : []).slice(-12).map(function (c) {
    return { role: c.role === 'model' ? 'model' : 'user', parts: [{ text: String((c.parts && c.parts[0] && c.parts[0].text) || '').slice(0, 1500) }] };
  }).filter(function (c) { return c.parts[0].text; });
  if (!contents.length) return { ok: false, error: 'empty' };
  const ctx = String(data.ctx || '').slice(0, 2500);
  const body = {
    systemInstruction: { parts: [{ text: aiSystem_() + (ctx ? '\n\n【情境】\n' + ctx : '') }] },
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
  const props = PropertiesService.getScriptProperties();
  const denied = () => out_({ ok: false, error: '請確認班級、學號和個人代碼' });
  if (!data || typeof data.code !== 'string' || !/^[a-zA-Z0-9_-]{16,128}$/.test(data.code)) return denied();
  const roster = JSON.parse(props.getProperty('CLASS_CODES') || '{}');
  if (!Object.prototype.hasOwnProperty.call(roster, data.code)) return denied();
  const student = roster[data.code];
  if (typeof student !== 'string' || !student || data.sid !== props.getProperty('SHEET_ID') || !data.sid) return denied();
  try {
    if (data.action === 'ping' && student === 'teacher') {
      const book = openBook_();
      const ready = Object.keys(ALLOWED).every(name => book.getSheetByName(name));
      return out_({ ok: ready, name: book.getName(), error: ready ? '' : '請先執行 initializeClass' });
    }
    if (data.action === 'models' && student === 'teacher') {
      return out_({ ok: true, models: listModels_(geminiKey_()) });
    }
    if (data.action === 'chat') {
      if (!reserveChat_(student)) return out_({ ok: false, error: '已達個人或班級用量上限' });
      return out_(chat_(data));
    }
  } catch {
    return out_({ ok: false, error: '請老師檢查班級或 AI 設定' });
  }
  if (data.action || student === 'teacher' || !Array.isArray(data.row) || data.row[2] !== student) return denied();
  if (!Object.prototype.hasOwnProperty.call(ALLOWED, data.sheet)) return denied();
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
    const sheet = openBook_().getSheetByName(data.sheet);
    if (!sheet) return out_({ ok: false, error: '請老師初始化班級' });
    // Keep a stable submission ID in the same row so retries survive a lost response.
    if (typeof data.submissionId !== 'string' || !/^[a-f0-9-]{36}$/.test(data.submissionId)) return denied();
    const column = row.length + 1;
    if (column > sheet.getMaxColumns()) sheet.insertColumnsAfter(sheet.getMaxColumns(), column - sheet.getMaxColumns());
    if (!sheet.getRange(1, column).getValue()) sheet.getRange(1, column).setValue('提交識別碼');
    const existing = sheet.getRange(1, column, sheet.getLastRow(), 1)
      .createTextFinder(data.submissionId).matchEntireCell(true).findNext();
    if (!existing) sheet.appendRow(row.concat(data.submissionId));
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: '寫入失敗' });
  } finally {
    lock.releaseLock();
  }
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
