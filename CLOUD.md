# Firebase 同步與維護

部署目標為本專案 Firebase `artale-guide-leoliang30`。GitHub Pages 建置預設採訪客模式。一般更新使用合成資料和 loopback 模擬器驗證。

## 本機驗證

以 Node.js 22.12 以上、JDK 21 和 Firebase CLI 15.18.0 執行。

```sh
npm ci
npm run test:rules
firebase emulators:start --project demo-artale-guide --only auth,firestore
```

另一終端機執行 `npm run dev:emulator`，使用 Vite 顯示的本機網址。使用 Auth emulator 建立合成 Google 帳號。Firestore 與 Auth 分別使用 `127.0.0.1:8080` 和 `127.0.0.1:9099`。模擬器建置只允許 Vite 開發模式和 loopback 網址。測試的專案與帳號均為模擬器資料。

`npm run test:rules` 驗證訪客、本人、其他使用者、真實與偽造 admin claim，以及禁止列舉私人集合、拒絕額外欄位、伺服器時間、版本推進、固定集合及公開查詢。`npm test` 包含存檔格式、並行分頁、衝突跨重新載入、使用者切換與訪客匯入的回歸測試。GitHub Pages 工作流程須通過這兩組測試才能部署。

`package.json` 鎖定 Firebase Node SDK 間接相依的 `@grpc/grpc-js` 和 `websocket-driver` 修補版本。更新 Firebase 後，先確認上游已採用修補版，再移除相應 override，並重跑相依稽核、瀏覽器建置與模擬器測試。

## 正式啟用與回退

1. 使用 Firebase Console 確認專案 ID 精確為 `artale-guide-leoliang30`，Firestore 位於主任選定的台灣區域。以該專案 Web App 的公開設定填寫 GitHub Actions Variables `VITE_FIREBASE_PROJECT_ID`、`VITE_FIREBASE_AUTH_DOMAIN`、`VITE_FIREBASE_API_KEY` 和 `VITE_FIREBASE_APP_ID`。本版接受 `artale-guide-leoliang30.firebaseapp.com` 作為驗證網域。
2. 經核准後在 [Firebase Authentication](https://console.firebase.google.com/project/artale-guide-leoliang30/authentication/providers) 啟用 Google、選擇專案支援電子郵件，並在登入設定加入 `leoliang30.github.io`。保留 Firebase 提供的支援網域，查對 OAuth 應用程式與授權清單。[Google 登入文件](https://firebase.google.com/docs/auth/web/google-signin)
3. 對照已通過審查的版次部署規則與索引，明確帶入專案 ID。回讀 [Firestore Rules](https://console.firebase.google.com/project/artale-guide-leoliang30/firestore/rules) 的版本與規則內容，並確認 [Firestore 索引](https://console.firebase.google.com/project/artale-guide-leoliang30/firestore/indexes) 已完成建置。

```sh
firebase deploy --only firestore:rules,firestore:indexes --project artale-guide-leoliang30
```

4. 以核准的專案成員 Google 測試帳號在桌面與行動瀏覽器驗證登入、資料同步及規則。完成驗證後才將 Actions Variable `VITE_ARTALE_CLOUD` 設為 `true`，執行 Pages 工作流程，並從正式 HTTPS 網址回讀結果。雲端初次對外開放時，另查對 Spark 配額與用量。
5. 需要暫停時，將 `VITE_ARTALE_CLOUD` 設為 `false` 並重新發布 Pages。舊版 Service Worker 開啟的分頁可能暫時保留舊程式。若發生規則暴露，先從後端發布上次已確認的 Firestore Rules，或用專門的暫停規則關閉受影響的操作。回讀 Firebase Rules 版本與正式 Pages 後再判定狀態。

Google 登入採 Firebase Popup。iOS／Android 安裝版需以實機驗證。若 Popup 受系統限制，可從一般瀏覽器開啟網站登入。安裝版與瀏覽器的儲存範圍依平台而異，訪客進度匯入須在其原始儲存範圍完成。若要求安裝版以重導登入，須先選定 Firebase 支援的部署方式及驗證網域，再做真機驗證。[Firebase 的重導登入相容做法](https://firebase.google.com/docs/auth/web/redirect-best-practices)

## 資料結構與存檔衝突

`users/{uid}` 保存 `schemaVersion`、`revision`、伺服器更新時間、目前角色與訪客匯入識別。這個帳號只能由同一 UID 存取。旗下 `characters/current`、`taskTemplates/current`、`taskCompletions/current`、`events/current` 和 `redemptionRecords/current` 各保存一個版本標記及一組私有 JSON 記錄。規則檢查集合、固定文件 ID、欄位、資料型別、版次和大小。JSON 中的角色、任務及兌換欄位由網站載入時逐欄驗證。每組上限為 180,000 字元。達上限時瀏覽器保留待同步資料並顯示匯出入口。歷史可用上限取決於實際文字長度和紀錄數量。

Firestore transaction 在寫入前重新讀取帳號版本。首次寫入會建立全部私有區段，之後只寫有變動的區段和帳號版本。伺服器拒絕舊版及跳版寫入。發生衝突時，系統保留裝置及雲端副本供匯出，使用者可保留雲端，或明確確認以整份裝置存檔覆蓋目前的雲端版次。確認後仍以同一版次核對。刪除角色或取消勾選是快照差異，再次連線的舊裝置也要通過相同核對。此機制沒有個別項目的自動刪除合併或墓碑清理時程。

訪客資料使用原有的 `artale-guide:tracker:v1`。瀏覽器支援 Web Locks 時，分頁在同一把鎖內重讀最新存檔後套用操作，其他分頁透過 storage event 回讀。舊版瀏覽器可使用單一分頁。訪客登入後確認匯入才會合併進度。既有角色、任務及活動的相同 ID 保留帳號版本，帳號已移除的內建資料保持移除。完成紀錄以角色、任務及週期比對。同一序號若訪客已兌換會帶入已兌換狀態。匯入收據與快照在同一交易寫入，每個帳號最多 180 份收據。每份瀏覽器訪客存檔只綁定第一次選擇匯入的帳號，保留原始訪客副本。匯入意義是一次性的合併，之後的訪客新操作繼續留在訪客存檔。

Firestore SDK 採用記憶體快取。登入後取得雲端存檔或同一 UID 的已確認本機副本才開放編輯。應用程式的離線待同步資料以 UID 及分頁識別寫入 `localStorage`。斷線後可在已有存檔的分頁繼續操作，回到線上後重新核對同步。重開分頁後，使用同一帳號在設定選取接續的待同步存檔。早期版本建立的草稿若缺少初次雲端版本確認，設定提供匯出。登出會移除該帳號的已同步本機快取並切回訪客。待同步副本可在同一帳號之後取回，手動登出會先提示。這些瀏覽器副本受本機存取權限管理。共用電腦應使用自己的瀏覽器設定檔。Service Worker 只快取公開網站資源。攻略工具的試算與記事仍使用本機儲存。

設定提供 JSON 匯出。正式資料移除須由核准維運人員確認 UID 後依資料移除流程處理五個私有子文件、帳號文件與 Authentication 使用者。本候選沒有網頁上的刪除帳號入口，瀏覽器端副本須在各裝置另外清除。

## 攻略資料、發佈及管理員

公開集合為 `taskTemplates`、`events`、`redeemCodes`、`classes`、`skills`、`monsters`、`maps`、`equipment`、`guides`、`announcements`、`updateLogs`。每則公告或攻略使用穩定 ID、標題、摘要、內文、來源分類與網址、遊戲版本、查證日期、發布狀態及版次。公開頁面取各分類最近更新的 24 筆已發布資料，可匿名查閱。草稿和發布寫入限 `admin: true` 的 Firebase ID token。系統設定中的管理畫面支援讀取最近更新的 30 筆、依 ID 定位其他資料、儲存草稿、發布與撤下。發布後的型式為各頁的攻略補充項目，現有追蹤器仍使用其本機的結構化任務和活動。已發布項目改名時沿用 ID，撤下用狀態保留原文件。

借助已核准的 Firebase 專案管理帳號和 Application Default Credentials（ADC）執行下列指令。權限使用原本核准的範圍。管理權限的 UID 應由主任明確指定，再從 Firebase Auth 核對。操作摘要記錄時間、項目、專案與 UID 雜湊，存入維護紀錄。私有憑證留在安全的本機或雲端憑證保管位置。

```sh
npm run cloud:admin -- grant UID --confirm=artale-guide-leoliang30
npm run cloud:admin -- revoke UID --confirm=artale-guide-leoliang30
```

管理者取得權限後，使用設定的「更新帳號權限」重新取得 ID token。撤銷會清除管理 claim 與撤銷 refresh tokens。已核發的 ID token 可能仍有效到原有效期限，最長約一小時。需要立即停止管理寫入時，直接從 Firestore Rules 停用公開寫入，直到權限事件解除。單一操作者應順序處理對同一 UID 的授權或撤權，避免與其他 claim 更新互相覆蓋。[Firebase 自訂權限](https://firebase.google.com/docs/auth/admin/custom-claims) · [Firebase 續期與撤銷](https://firebase.google.com/docs/auth/admin/manage-sessions)

資料初始化預演可以直接執行。正式初始化從專案既有公告快照建立草稿，依穩定的官方 ID 只新增缺少的項目。重跑會略過既有資料，保留人工編修及發布狀態。正式操作前核對當期來源檔，再由管理者在設定審核草稿並發布。

```sh
npm run cloud:seed -- --plan
npm run cloud:seed -- --confirm=artale-guide-leoliang30
```

若要在模擬器驗證初始化，可在已啟動的 loopback 環境設定 `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`，改用 `npm run cloud:seed -- --emulator`。管理腳本的模擬器驗證用 `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099` 加 `--emulator`。這些命令會驗證目前執行位置的主機與專案 ID。

## 上線驗收情境

- 兩台裝置登入同一合成或獲准測試帳號，新增角色或勾選後互相回讀。
- A 離線編輯、B 線上刪除或修改同一項目，A 回線時保留兩份並顯示衝突，直到選擇才改變雲端。再以較舊的裝置副本重跑。
- A 的帳號已有進度，B 匯入訪客資料，核對重複 ID、兌換狀態、匯入重試及不同帳號切換。
- A 登出並換帳號，B 保持登入，檢查 A 的新帳號畫面與瀏覽器待同步區只提供該帳號的可取回資料。檢查同一瀏覽器分頁的登出傳播。
- 管理員授權及撤銷後強制更新 token，驗證草稿、發布和撤下。一般使用者與訪客無法讀草稿或修改公開資料。
- 桌面、iOS 與 Android 從 HTTPS 開啟。行動裝置測試安裝、重開、離線回線和瀏覽器／獨立視窗登入。
