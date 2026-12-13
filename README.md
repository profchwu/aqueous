# 神奇的水溶液｜數位互動學習網

翰林國小自然五上〈單元三：神奇的水溶液〉的數位學習網站。純前端（HTML／CSS／JavaScript），可直接用 GitHub Pages 發布，手機、平板、電腦都能瀏覽。

## 功能

- **課前前測**：10 題（3 題互動實驗＋7 題隨機選擇）
- **單元測驗**：3-1 溶解、3-2 酸鹼、3-3 導電各 5 題；單元總複習 10 題
- **互動實驗題**：溶解量模擬、石蕊試紙／紫色高麗菜汁檢測、LED 導電測試、酸鹼中和
- **虛擬水溶液實驗室**：粒子模擬溶解、飽和、加熱蒸發再結晶、指示劑擴散、CO₂ 氣泡、pH 計、導電 LED，含 7 項實驗任務（不計分）
- **成績自動寫入 Google 試算表**：欄位與原「水溶液測驗回覆表」相同（5 個分頁）
- **AI 科學老師（Gemini，選用）**：右下角對話視窗；測驗中要提示（不給答案）、答後請 AI 講解、交卷後 AI 學習回饋與思考問題、虛擬實驗室請 AI 看實驗；對話記錄寫入試算表「AI教學聊天室」欄
- 本機「我的紀錄」、離線暫存與重新上傳
- 互動式線上教材連結、8 個延伸科學資源

## 檔案結構

```
index.html          首頁與頁面骨架
css/style.css       樣式（和風藍染配色、RWD）
setup.html          教師設定頁：指定試算表、產生學生連結與 QR Code
js/config.js        預設設定（可不改）
js/questions.js     題庫（可自行增修）
js/labs.js          測驗內的互動實驗
js/vlab.js          虛擬水溶液實驗室
js/app.js           路由、登入、出題、計分、上傳
apps-script/Code.gs Google Apps Script（成績寫入試算表）
```

## 設定成績回傳 Google 試算表（教師設定頁）

打開 **`setup.html`**（網站頁尾「教師設定」），照頁面三個步驟操作：

1. 將 apps-script/Code.gs 貼到 Apps Script。再依下列方式設定。

在指令碼屬性設定 SHEET_ID（固定的試算表 ID）和 CLASS_CODES（JSON 物件，鍵為每人不同的隨機代碼，值為字串學號）。每個代碼請使用至少 16 位英數亂數，私下逐人發給學生。教師測試用另一個代碼，學號填 teacher。在編輯器執行 initializeClass 建立分頁。

2. 以教師身分部署網頁應用程式，讓班級可連線。更新現有部署時選擇新版本，停用其餘舊版網址。
3. 在 setup.html 貼上部署及試算表網址，使用教師代碼測試，分享學生連結。個人代碼只在私下傳送，請勿放進網址或 Git。
4. 換班前先確認待傳成績已送達。新版只暫存本分頁的作答資料。

> 試算表建議設為「限制」，只有老師能看；學生不需要試算表權限，成績由 Apps Script 代寫。

## 設定 AI 科學老師（選用）

到 [Google AI Studio](https://aistudio.google.com/apikey) 取得 Gemini API Key，二選一：

- **全班使用（建議）**：Apps Script →「專案設定 → 指令碼屬性」新增 `GEMINI_API_KEY`。學生看不到金鑰，對話經 Apps Script 轉送，每人每分鐘 6 次，全班每分鐘 60 次，每 UTC 日 500 次對話請求（模型重試可能額外計費）。
- **只在這台電腦使用**：在教師設定頁第 4 步，或網站 AI 對話視窗右上角 ⚙ 貼上金鑰；只存在該瀏覽器（localStorage），不會上傳。請勿在學生共用電腦輸入老師的金鑰。

提示詞採 **RTFC 架構**（Role／Task／Format／Constraint），可在教師設定頁第 5 步修改；全班模式請貼到指令碼屬性 `AI_PROMPT`。

預設模型為 **gemini-3.5-flash-lite**（金鑰清單中沒有時自動選最新的 Flash）。可在教師設定頁「測試連線」後改選；全班模式也可在指令碼屬性加 `GEMINI_MODEL` 指定，或改 `js/config.js` 的 `AI_DEFAULT_MODEL`。模型忙碌時會自動重試並暫時改用其他 Flash 模型。

## 發布到 GitHub Pages

Repository → **Settings → Pages** → Source 選 **Deploy from a branch**，Branch 選 `main`、資料夾 `/ (root)` → Save。約 1 分鐘後網址為 `https://<帳號>.github.io/aqueous/`。

## 注意

- 題目與答案寫在 `js/questions.js`，公開網站的原始碼看得到答案；適合形成性評量與自學，不適合作為正式考試。
- 互動實驗的數值依常見溶解度與指示劑資料簡化，僅供教學示意。
- 外部資源僅提供連結，內容著作權屬各原網站。

## 開發紀錄

- [Prompt 開發說明（互動版，可一鍵複製）](https://profchwu.github.io/aqueous/tutorial.html)
- [Prompt 開發說明（docs/PROMPTS.md）](docs/PROMPTS.md)：6 大步驟、關鍵提示詞與 RTFC 提示詞。
