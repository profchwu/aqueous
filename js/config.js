/* =========================================================
 * 網站設定（老師只需要改這個檔案）
 * ---------------------------------------------------------
 * SHEET_WEB_APP_URL：Google Apps Script「網頁應用程式」部署後的網址
 *   （以 https://script.google.com/macros/s/.../exec 結尾）
 *   設定步驟請見 README.md 或 apps-script/Code.gs 上方說明。
 *   留空時，可用「教師設定」頁（setup.html）產生學生連結；
 *   兩者都沒有時，成績只會存在學生自己的瀏覽器，不會上傳。
 * ========================================================= */
const SITE_CONFIG = {
  SHEET_WEB_APP_URL: '',

  // SHEET_ID：預設儲存的 Google 試算表 ID（網址 /d/ 與 /edit 之間那段）。
  //   也可以不填，改用「教師設定」頁（setup.html）產生的學生連結指定。
  SHEET_ID: '',

  // AI 科學老師預設模型（清單中有這個模型就預設選它；沒有則自動選最新的 Flash）
  AI_DEFAULT_MODEL: 'gemini-3.5-flash-lite',

  // 互動式線上教材（原網站連結）
  MATERIAL_URL: 'https://aqueous.framer.website/',

  // 頁尾製作群
  CREDIT: '國立清華大學 邱子軒 易靖 設計製作｜翰林五上自然《神奇的水溶液》數位教學資源整合'
};
