# SpeakPolish — 個人英文潤飾與語音練習 App

這是一個專為手機操作設計的個人英文潤飾 PWA（網頁 App），你可以：
- 輸入英文草稿後，選擇語氣（自然道地 / 日常口語 / 商務專業 / 精簡俐落 / 學術正式）
- 支援 **Gemini AI**、**OpenAI / 相容 API**，以及 **免 API Key 的 LanguageTool 免費文法檢查**
- 查看 **原文 vs 修飾後差異對照 (Diff)** 與 **繁體中文修改解析 / 進階單字升級**
- 一鍵 **播放修飾後的英文語音**（支援瀏覽器/手機內建語音、OpenAI 自然語音，以及選用的 Edge 神經網路語音），並提供語速調整與單句循環跟讀

---

## 如何在手機上使用？

### 方法 A：免開電腦、隨時隨地用手機開啟（推薦）
這個 App 的前端是純靜態網頁（PWA），你可以直接免費部署成 HTTPS 網址：
1. 前往 **[Netlify Drop](https://app.netlify.com/drop)**、**Cloudflare Pages** 或 **GitHub Pages**。
2. 將整個 `english-polisher` 資料夾拖曳上傳（或推送至 GitHub）。
3. 用手機打開產生的 `https://...` 網址：
   - **iPhone (Safari)**：點擊下方「分享」圖示 → **「加入主畫面」**
   - **Android (Chrome)**：點擊右上角選單 → **「安裝應用程式」/「加到主畫面」**
4. 點開 App 右上角 **⚙️ 設定**，貼上你的 Gemini 或 OpenAI API Key（金鑰只會保存在你手機本地），即可開始使用！

### 方法 B：同一 Wi-Fi 下透過電腦快速啟動（含 Edge 自然語音）
如果你想先在手機上試用，或想使用免費的 Microsoft Edge 神經網路語音：
1. 在此資料夾執行：
   ```powershell
   python server.py
   ```
   （若想啟用 Edge 神經網路語音，可先執行 `pip install edge-tts`）
2. 終端機會顯示一組同 Wi-Fi 網址（例如 `http://192.168.x.x:5050`）。
3. 手機連上同一個 Wi-Fi 後，用瀏覽器開啟該網址即可使用。
