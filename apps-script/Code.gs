/**
 * 神奇的水溶液：測驗成績回傳 Google 試算表
 * ------------------------------------------------------------
 * 安裝步驟（只需做一次，約 3 分鐘）：
 *  1. 用「擁有」試算表的帳號開啟「水溶液測驗回覆表」
 *  2. 上方選單：擴充功能 → Apps Script
 *  3. 刪除預設內容，貼上本檔全部程式碼，按 💾 儲存
 *  4. 右上角「部署」→「新增部署作業」→ 類型選「網頁應用程式」
 *       說明：水溶液成績回傳
 *       執行身分：我
 *       誰可以存取：所有人
 *     → 部署 → 依指示授權 → 複製「網頁應用程式網址」（.../exec）
 *  5. 把網址貼到網站 js/config.js 的 SHEET_WEB_APP_URL
 *
 * 之後若修改本程式，要用「部署 → 管理部署作業 → 編輯 → 版本：新版本」
 * 重新部署，網址不變。
 *
 * 資料格式：網站以 POST 傳入 JSON：{ sheet: "分頁名稱", row: [...] }
 * 只接受下列 5 個分頁，欄位順序與原本的回覆表相同。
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

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const data = JSON.parse(e.postData.contents);
    const n = ALLOWED[data.sheet];
    if (!n) return out_({ ok: false, error: 'unknown sheet' });
    const expected = headersFor(n).length;
    if (!Array.isArray(data.row) || data.row.length !== expected) return out_({ ok: false, error: 'bad row length' });

    // 只接受字串，長度上限避免濫用；開頭為 = + - @ 的內容加上 ' 避免被當成公式
    const row = data.row.map(function (v) {
      let s = String(v == null ? '' : v).slice(0, 5000);
      if (/^[=+\-@]/.test(s)) s = "'" + s;
      return s;
    });

    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sh = ss.getSheetByName(data.sheet);
    if (!sh) {
      sh = ss.insertSheet(data.sheet);
      sh.appendRow(headersFor(n));
      sh.setFrozenRows(1);
    }
    sh.appendRow(row);
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return out_({ ok: true, service: '神奇的水溶液 成績回傳', time: new Date().toISOString() });
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
