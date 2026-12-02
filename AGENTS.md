# Artale Guide 維護方式

這份文件提供本專案的技術位置及維護規則。專案狀態從 README 與 ROADMAP 讀取。

- `src/App.tsx`、`src/Dashboard.tsx`、`src/styles.css` 管理導覽、首頁與共用呈現。新增功能頁時核對桌面導覽、行動全部功能清單、頁內入口和直接網址。
- `src/tracker/` 管理本機角色、任務、時程、活動與序號。資料結構調整時驗證舊版資料讀取、角色與帳號範圍以及台灣日期切換。
- `src/guide/` 管理攻略、引用及工具。正式資料從繁中台服來源核對。保留版本、查證日期及來源，將玩家建議與待確認欄位標示清楚。
- `src/Platform.tsx` 和 `vite.config.ts` 管理安裝及離線。正式版相依的資源須在 Pages 子路徑和離線環境可正常讀取。
- 以 `npm ci` 安裝鎖定版本，以 `npm run lint`、`npm test`、`npm run build` 驗證變更。操作流程調整後用 production preview 檢查桌面與行動版。
- 官方資料自動來源、存取條件、更新失敗保留策略與人工審核狀態由 `DATA_SOURCES.md` 說明。未確認的來源或數值留待查證。
- 若增加 Firebase，使用獨立的本專案環境。分別驗證管理員授權、身分驗證、Firestore Rules 與跨裝置衝突。客戶端建置只容許公開設定。
- 首頁裝飾地圖及圖示源自 `scripts/draw-atlas.py`。其他素材先查使用權。
- 修改前回讀現行資料與差異。發佈前補 CHANGELOG，並在 ROADMAP 記錄可操作、待補證與尚未啟用的功能。
