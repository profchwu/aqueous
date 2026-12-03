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
  if (p.action !== 'ping') return out_({ ok: true, service: '神奇的水溶液 成績回傳' });
  try {
    const ss = openBook_(p.sid);
    Object.keys(ALLOWED).forEach(function (n) { ensureSheet_(ss, n); });
    return out_({ ok: true, name: ss.getName(), url: ss.getUrl(), tabs: Object.keys(ALLOWED) });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}

/** 寫入成績：POST JSON { sid, sheet, row } */
function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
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
