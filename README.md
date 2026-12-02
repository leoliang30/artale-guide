# Artale Guide 楓之航誌

Artale 繁中台服的玩家攻略和進度工具。以台灣時間（Asia/Taipei）顯示日期、活動和已查證的任務時程。

[開啟 Artale Guide](https://leoliang30.github.io/artale-guide/) · [部署紀錄](https://github.com/leoliang30/artale-guide/actions/workflows/pages.yml)

## 開發與檢查

需要 Node.js 22.12 以上。

```sh
npm ci
npm run dev
npm run lint
npm test
npm run build
npm run preview
```

開發伺服器提供熱更新。用 `npm run preview` 驗證 `dist/`、安裝條件或 Service Worker。GitHub Pages 以 HTTPS 提供正式版。

## 使用

- 從角色管理建立與切換角色，再至每日或每週任務維護進度。
- 活動中心可查閱活動期間與來源，序號頁可維護本機兌換狀態。
- 首頁顯示依目前選擇角色計算的進度與建議。
- 在系統設定切換佈景並查看 iPhone Safari 與 Android Chrome 加入主畫面的方式。
- 訪客資料保存在目前的瀏覽器。同一網址、瀏覽器及設定檔才會讀到同一份資料。訪客進度可離線使用。啟用雲端的版本可在「系統設定」以 Google 登入，另行選擇是否匯入訪客進度。

## GitHub Pages

在目標 repository 的 Settings → Pages 將來源設為 **GitHub Actions**。合併到 `main` 後，Pages 工作流程執行 lint、測試、TypeScript 檢查、打包與部署。Pull request 只檢查。以 `main` 手動觸發 **GitHub Pages** 可重建。站內用雜湊路由，包含深層網址的重新整理均由相同入口載入。

部署後在 HTTPS 驗證首頁與任務、Chrome 的 Service Worker、離線再開啟、任務重新整理保存、版本更新提示及 iPhone Safari 加入主畫面。手機和桌面應各自測試操作。

### 2026-12-02｜Google 登入正式部署

正式 Pages 使用 `VITE_ARTALE_CLOUD=true` 部署 commit `795c2ac`。Firebase 已啟用 Google 登入並授權 `leoliang30.github.io`，正式 Firestore 規則的遠端與本機 SHA-256 一致，11 個索引皆為 READY。[Pages 部署 46861110902](https://github.com/leoliang30/artale-guide/actions/runs/46861110902)

正式站「使用 Google 登入」已驗證可開啟 Google 帳戶登入畫面。待驗本人授權返回、同一帳號兩台實機同步及手機 PWA 安裝。

## 資料與素材維護

來源與更新方式詳見 [DATA_SOURCES.md](DATA_SOURCES.md)。修改遊戲資料時保留官方網址、更新日期和未確認欄位。裝飾地圖與程式圖示是本專案原創，已收錄在 `public/`。如需重新生成，可用安裝 Pillow 的 Python 執行 `python scripts/draw-atlas.py`。

專案使用 GitHub Pages 與 Firestore Standard（台灣 `asia-east1`）。雲端模擬器、規則驗證、管理者授權及資料初始化見 [CLOUD.md](CLOUD.md)。若網站設定頁顯示「待啟用」，本次部署以訪客模式運作。詳細驗收範圍見 [ROADMAP.md](ROADMAP.md)。
