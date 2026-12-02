# Artale 資料來源

目前攻略基準為 2026-11-24 台灣正式版平衡更新及 2026-12-01 台灣正式版更新。首次查核時間為 2026-12-02，時區 Asia/Taipei。

| 資料 | 官方入口 | 使用方式 |
| --- | --- | --- |
| 公告、維護和活動 | [官方公告](https://artale.live/tw/updates) | 顯示題名、公告日、類別及原文連結。 |
| 職業和技能 | [11/24 職業平衡](https://artale.live/tw/patch-notes/cygnus-knights)、[冒險家職業](https://artale.live/tw/guide/nws53a6c881afb1a37856f270b5d50)、[皇家一轉](https://artale.live/tw/guide/yj0wn178vanpe9tjbtv6eo0s) | 17 職業。五個皇家職業 133 筆技能上限，12 個冒險家收錄該版公告未刪除的 130 筆技能上限及 24 筆代表性數值。未列於該公告的冒險家技能待確認。其他等級倍率、前置、四轉解鎖條件以遊戲及官方資料為準。 |
| 練功地圖 | [官方狩獵指南](https://artale.live/tw/guide/nws5ba5b49e8cb32a29d515d01ddc1) | 14 段路線、22 種怪物及 13 張地圖的主要掉落。個別怪物掉落來源和機率待確認。內文有測試伺服器截圖，站內採該指南的建議範圍。 |
| 組隊、裝備和掉落 | [組隊任務教學](https://artale.live/tw/guide/party-quest)、[突襲 BOSS 掉落](https://artale.live/tw/guide/raid-drop) | 六項副本的一般入場條件、實際入口、獎勵及選錄突襲裝備數值。活動例外請核對當期公告。 |
| 拍賣與價格 | [拍賣場教學](https://artale.live/tw/guide/nws0d9f9525799d1fb9f0532596ac1) | 一般交易規則。市價由玩家記錄現場觀察。 |
| 活動、序號與重置 | [皇家登場紀念](https://artale.live/tw/events/cqlht8fzxkriqqavn37k3g9g)、[11/17 商場公告](https://artale.live/tw/updates/r5ante5jjk0sblhjcu35wpqu)、[創作者活動](https://artale.live/tw/news/zyxsxrz0z1mevamwmka7owv5)、[公開 35 組序號](https://artale.live/tw/updates/qbd75l25nnyw1hsdcwe24ei9)、[11/24 序號活動](https://artale.live/tw/updates/s8327xod0zq9qvaxrvr3p6z3) | 皇家任務和每週突襲各按其適用公告設定重置。序號是否已兌換由使用者勾選。 |
| 卷軸機率與工具 | [官方機率入口](https://artale.live/tw/probability) | 工具以玩家輸入值做獨立試算。複合遊戲精算、特殊倍率與取整流程待確認。 |

職業強弱、無課路線、配點及練功偏好是站內建議。缺少同版本證據的 HP、MP、基礎 EXP、一般怪掉落率和即時成交價標為待確認。遊戲攻略文字由專案自行摘要，圖片和原始文章由官方頁承載。

## 例行更新

- 2026-12-02 已讀取 [robots.txt](https://artale.live/robots.txt)。當時一般公共頁允許讀取，制裁名單 API 禁止自動存取。公開來源查核未找到 Artale 對外公告 API 或 RSS 的官方文件。[MapleStory Worlds 平台條款](https://maplestoryworlds.nexon.com/ko/legal/tos/1013) 限制使用機器人檢索服務，對獨立的 `artale.live` 官網適用範圍待確認。預設維持人工查核快照。取得官方核准此一範圍後，才設定 GitHub Repository Variable `ARTALE_PUBLIC_HTML_AUTHORIZED=true`，或執行前設定同名本機環境變數。另見 [Artale 營運政策](https://artale.live/tw/policy)。
- GitHub Actions 每日約 10:22（台灣時間）執行。程式每次先讀 robots，再以有明確識別、低頻串行請求讀取數個公開索引、前五筆公告和固定的活動、序號及職業公告參考。沒有登入資料、Cookie 或私有 API 相依。
- 公告以官方路徑上的識別去重。保存原始網址、分類、發文日期、首見及最後變更時間。索引欄位與選定的內文各計算 SHA-256。快照保存資料版本與取得時間。較早的公告若不在前五筆，該次只偵測索引欄位的異動。
- 解析結構失效、robots 禁止、網路失敗或請求超時時，保留最後成功快照並讓工作流回報失敗。每日比對內容版本，有變動才提交快照與觸發 Pages 正式部署。
- 人工更新使用 `npm run data:refresh`，或在 Actions 選「更新 Artale 官方公告」執行。若本機 Node 無法辨識已裝於系統的信任憑證，可使用支援 `--use-system-ca` 的 Node 執行 `node --use-system-ca scripts/refresh-data.mjs`，維持 TLS 驗證。
- 新增或異動事件與序號來源會標記在快照的 `pendingReviews`。人工核對原文的生效時間、限制、獎勵與重置範圍後，才能改寫站內規則、活動、序號或主觀養成建議。
