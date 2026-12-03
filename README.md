# 神奇的水溶液｜數位互動學習網

翰林國小自然五上〈單元三：神奇的水溶液〉的數位學習網站。純前端（HTML／CSS／JavaScript），可直接用 GitHub Pages 發布，手機、平板、電腦都能瀏覽。

## 功能

- **課前前測**：10 題（3 題互動實驗＋7 題隨機選擇）
- **單元測驗**：3-1 溶解、3-2 酸鹼、3-3 導電各 5 題；單元總複習 10 題
- **互動實驗題**：溶解量模擬、石蕊試紙／紫色高麗菜汁檢測、LED 導電測試、酸鹼中和
- **虛擬水溶液實驗室**：粒子模擬溶解、飽和、加熱蒸發再結晶、指示劑擴散、CO₂ 氣泡、pH 計、導電 LED，含 7 項實驗任務（不計分）
- **成績自動寫入 Google 試算表**：欄位與原「水溶液測驗回覆表」相同（5 個分頁）
- 本機「我的紀錄」、離線暫存與重新上傳
- 互動式線上教材連結、8 個延伸科學資源

## 檔案結構

```
index.html          首頁與頁面骨架
css/style.css       樣式（和風藍染配色、RWD）
js/config.js        ← 老師要改的設定（成績回傳網址）
js/questions.js     題庫（可自行增修）
js/labs.js          測驗內的互動實驗
js/vlab.js          虛擬水溶液實驗室
js/app.js           路由、登入、出題、計分、上傳
apps-script/Code.gs Google Apps Script（成績寫入試算表）
```

## 設定成績回傳 Google 試算表

1. 以**擁有者帳號**開啟「水溶液測驗回覆表」→ **擴充功能 → Apps Script**
2. 貼上 `apps-script/Code.gs` 全部內容並儲存
3. **部署 → 新增部署作業 → 網頁應用程式**：執行身分「我」、存取權「所有人」→ 部署並授權
4. 複製網址（`https://script.google.com/macros/s/…/exec`），貼到 `js/config.js` 的 `SHEET_WEB_APP_URL`
5. 推送到 GitHub 後即生效

> 試算表建議設為「限制」，只分享給授課老師；學生不需要試算表權限，成績由 Apps Script 代寫。

## 發布到 GitHub Pages

Repository → **Settings → Pages** → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)` → Save。約 1 分鐘後網址為 `https://<帳號>.github.io/aqueous/`。

## 注意

- 題目與答案寫在 `js/questions.js`，公開網站的原始碼看得到答案；適合形成性評量與自學，不適合作為正式考試。
- 互動實驗的數值依常見溶解度與指示劑資料簡化，僅供教學示意。
- 外部資源僅提供連結，內容著作權屬各原網站。
