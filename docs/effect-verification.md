# Effect 驗證指南

2026-12-26 依程式基準 `ced9101` 與第四十二批七關音效時機調整核對 E04 入口。本文件列出驗證方法、測試入口與覆蓋範圍。
現行契約與十二關差異見 [架構與維護指南](effect-usage.md)。Effect 整合與契約相關的執行結果、版本、數據及限制追加到 [採用歷史](history/effect-adoption.md)；一般玩法、動畫與視覺的驗證摘要放在對應關卡設計文件或專項紀錄。
維護既有關卡及新增關卡都依本指南選擇檢查，不因沿用共用 helper 就省略整合驗證。

## 按變更選擇驗證

| 變更範圍 | 必要檢查 | 瀏覽器補充 |
| --- | --- | --- |
| 純文件／連結 | 核對來源、相對連結與章節錨點；搬移歷史時比對完整內容。 | 不需要因此重跑遊戲。 |
| domain／幾何／狀態欄位 | 相關 domain 測試、`npm test`；有快照變動時補目前格式／舊格式／矛盾狀態恢復。 | 受影響配置、手勢、取消與部分工作重載；場景變更檢查桌面與直向手機固定視角。 |
| 固定取景／相機範圍／進出場 | 沿用幾何變更檢查，核對全階段與配置的投影範圍、整車／工具極限、手動起終點及自動離場距離；只做文件評估則依純文件列。 | 按[取景驗收](mission-design.md#取景驗收)比較同畫布尺寸前後主體大小，逐邊說明保留／裁減；實際操作、取消、部分工作重載與交接，不能只拍停車畫面。 |
| E01／E02 資源／初始化 | scene、connection 的部分初始化與獨立清理；分類錯誤、純取消與混合 cleanup defect。 | 啟動失敗、離場、單一 canvas、音效 close 失敗後仍清理。 |
| E03／E04 frame／音效 | 首次及後續排程、frame／HUD 拋錯；同步／非同步 unlock 失敗、pending 合併與取消。 | 手勢內解鎖、重試、故障離場；消防另驗水聲部分初始化回滾。 |
| E04 動作與材質音效 | [素材與節點測試](../src/runtime/audio.test.ts)核對發布與封存母檔的清單、格式、峰值、限頻、旁白降音量、重試、取消與釋放。[發布檔測試](../scripts/sfx-assets.test.mjs)核對 Ogg Opus 清單、母檔雜湊與音長。[十二關事件測試](../src/missions/sounds.test.ts)核對十二關請求聯集與發布清單一致、同關共用素材只請求一次，以及操作、動畫落點、取消及部分進度。 | 依[各關對照](mission-design.md#十二關觸發對照)檢查手勢與聲音同步、連續操作、靜音與離場。正式建置核對離線短音。 |
| 選關與各關 MIDI 配樂 | [配樂測試](../src/runtime/mission-music.test.ts)解碼發布樂譜，驗證卡農聲部應答、鐵砧敲擊拍點、樂句銜接、插曲返回、旁白壓低音量、隱藏／靜音取消與讀檔重試。[音色測試](../src/runtime/music-render.test.ts)涵蓋 25 首聲部分配、鋼琴短音、實際 SF3 解碼與 worker 清理。 | 點卡片後先檢查開場曲，再操作場景或提示；另驗配樂／總靜音、消防兩位救援對象落地收梯換曲、蓋房子吊車離場換曲、碼頭兩方向貨船離岸換曲、客船揮手時重玩／回選關、修馬路、交通救援及山路搶通的通車換曲、末班接送車及第四班列車離站換曲、清潔隊交班、稻穀貨車首次移動、拖網船收袋後掉頭、重機移動插曲；[PWA 案例](../tests/e2e/pwa.spec.mjs)核對樂譜、音色庫預快取，以及離線開場的實際合成路徑。 |
| 各關預錄語音／台詞 | `voice:check`、runtime／各關 narration、共用與修路 lifecycle；缺檔、台詞／設定／cue／音檔修改及過期轉錄紀錄拒絕。 | 介紹／提示交接、重播、靜音、續玩、離場、直向手機及正式離線播放。 |
| E05／E06 存檔 | storage／snapshot、任務 persistence；正式／開發部分進度、memory 優先、刪除遮蔽、同步 pagehide。 | 當前格式續玩、舊／缺欄位／矛盾格式開新局、storage 拒絕、重新選關與重載。 |
| E07／E08 組裝／診斷 | service 隔離、audio Layer 生命週期、四階段故障、平行載入、summary／logger／clock 失敗。 | success／failure／cancelled 摘要、快速導航、reload／HMR、正式 lazy 載入。 |
| E09 autosave | TestClock 首次等待、正常週期、hidden、取消、save／frame 互相監督；正式／開發 session。 | 凍結 rAF 仍存檔、hidden 不定期寫、pagehide 同步、離場停止、故障清理。 |
| 全站導航／PWA | navigation／PWA 測試涵蓋連續取消的清理屏障、有界重試、安裝與快取確認、重連及取消。 | 快速切關及延遲 close、PWA 故障頁、正式版下載中斷、離線開關卡、補檔及版本更新。 |
| 新關卡 | 上述適用邊界、任務登記、fixture、共用 adapters 與 runner；核對 [新增清單](effect-usage.md#設計與新增關卡)。 | 新關實際互動、reload／HMR、離場與正式入口；缺少手動測試入口時先補入口才使用該套案例。 |

跨模組、runtime、服務組裝或瀏覽器行為變更執行 `npm run check`（離線語音核對、完整 Node 測試、TypeScript 與正式建置）。
共用 helper 變動須涵蓋全部呼叫端；單關修改則驗受影響關卡與共用契約，不機械式重跑無關完整通關。

## 共用測試與任務登記

| 測試入口 | 覆蓋責任 |
| --- | --- |
| [共用 lifecycle](../src/missions/lifecycle.test.ts)／[修路 lifecycle](../src/missions/road-repair/lifecycle.test.ts) | 部分 scene／connection 初始化、清理順序與失敗、frame／HUD 故障及可選音效。 |
| [共用 persistence](../src/missions/persistence.test.ts)／[修路 persistence](../src/missions/road-repair/persistence.test.ts) | 目前 Schema、不變量、部分進度、正式／開發保存、上一回合與同步離頁。 |
| [共用 services](../src/missions/services.test.ts)／[修路 services](../src/missions/road-repair/services.test.ts) | 替換 persistence／audio、scope 所有權、啟動故障與重訪；共用檔也含其他十關的正式／開發 autosave。 |
| [修路 autosave](../src/missions/road-repair/autosave.test.ts) | 修路正式／開發 session 的獨立排程、hidden、取消及 worker／frame 失敗。 |
| [快照 fixtures](../tests/helpers/snapshots.ts) | 修路以外十關的有效部分進度及測試輸入；包含清潔隊。 |
| [runtime 測試](../src/runtime/) | mission-lifecycle、frame-loop、audio-unlock、storage、snapshot、mission-startup、autosave 的共用契約與故障隔離。 |
| [app 測試](../src/app/) | progress／development 記憶體與 storage、navigation 取消屏障、PWA 重試與取消。 |
| 各關 `domain/*.test.ts` | 遊戲規則、配置、幾何、取消及 resume 不變量；不依賴瀏覽器 runtime。 |

**十二關皆已列入共用 Node 整合測試或修路專用測試；runtime／storage／startup／autosave 四個手動故障頁也皆可選十二關。**
清潔隊沿用共用 fixture：版本 2 的部分升桶進度、明確版本 1 舊檔及矛盾完成狀態；正式／開發 key 與其他關卡隔離。
完整遊玩另有 [正式互動測試](../tests/e2e/sanitation.spec.mjs) 及 [開發測試](../tests/e2e/development.spec.mjs)。
入口登記與實際執行分開記錄；清潔隊本次四頁的模式、故障與結果見[驗證歷史](history/effect-adoption.md#2026-10-24-清潔隊手動故障頁補齊)。
警察臨檢改版沿用上述入口：fixture 為 version 3 的部分重機行程與已選角色，另含明確 version 2 五步舊檔（domain 另拒絕 version 1）及缺少選中重機的矛盾完成狀態。共用 adapters 遍歷左右配置、兩台重機、兩種一般車順序、三個查驗索引、所有階段、兩種自動進場及警員走向車旁／陪同／上車的中途快照；[警察 CI 案例](../tests/e2e/police.spec.mjs) 與 development spec 同步改為六步臨檢／拖吊流程。實際執行見[歷史](history/effect-adoption.md)。
PWA 故障頁測試全站註冊控制器，不按關卡分列。歷史八關瀏覽器結果的範圍保持原樣，不視為每次已重跑九關。

蓋房子 v7 的[規則測試](../src/missions/house-build/domain/arrival.test.ts)核對交接、附屬設施順序及入住時間。[投影測試](../src/missions/house-build/domain/framing.test.ts)檢查工程車出入、車庫、庭院和家庭車。[共用 services](../src/missions/services.test.ts)驗證離場時只發一次徽章、提早離場存檔及續播至終點。[正式案例](../tests/e2e/house.spec.mjs)檢查提前回選關、車庫與家庭車中途重載、換曲及重玩。[開發案例](../tests/e2e/development.spec.mjs)從 `stage=complete` 驗證入住步行時 HMR。實際執行範圍見[完工演出](mission-design.md#蓋房子完工演出)。

警察二選一提示另有純提示時鐘與六尺寸底圈／箭頭投影測試；police／development CI 維護輪播、直接抓另一台、點按取消、部分續玩、減少動態及提示清理案例。一般提示的實際驗證範圍與限制見[關卡設計紀錄](police-checkpoint-proposal.md#2026-10-28-提示實作與驗證)，不追加 Effect 採用歷史。

十關停靠提示由[共用狀態測試](../src/runtime/parking.test.ts)、[八關投影](../src/missions/parking-view.test.ts)、[農場投影](../src/missions/farm-view.test.ts)及[碼頭投影](../src/missions/port-view.test.ts)核對，均由 `npm test` 收錄。實際操作與四邊取景見[十關停靠紀錄](mission-design.md#2026-12-12-十關停靠提示)。碼頭涵蓋兩種運貨方向、鏡射、抓取、對準、取消及減少動態。[碼頭 CI](../tests/e2e/port.spec.mjs)檢查船車停靠時隱藏圓圈，進入搬貨後恢復取貨提示。實際執行範圍見[碼頭停靠紀錄](mission-design.md#2026-12-12-碼頭停靠提示試做)。

列車轉乘已加入上述三個共用 adapters、有效部分滑門 fixture、舊 version 0／矛盾完成 fixture、四個手動頁選單與正式／開發 CI 入口。`npm test` 的 domain glob 收錄新關兩個測試檔，正式 `testMatch` 包含 `rail.spec.mjs`；本機以內建瀏覽器驗證，沒有啟動 Playwright 套件。實際範圍見[第十關設計](rail-transfer.md)及[Effect 歷史](history/effect-adoption.md)，不把登記本身當作執行結果。

農場收穫的三組 adapters、v1 部分夾運／v0／矛盾完成 fixture 及四個手動頁都已登記。`npm test` 收錄 [16 條流程及中斷測試](../src/missions/farm-harvest/domain/farm.test.ts)與[四尺寸投影](../src/missions/farm-view.test.ts)。瀏覽器 CI 包含[正式滑鼠與觸控](../tests/e2e/farm.spec.mjs)、[開發跳階](../tests/e2e/development.spec.mjs)、[語音](../tests/e2e/narration.spec.mjs)及[PWA](../tests/e2e/pwa.spec.mjs)。實跑項目見[農場紀錄](farm-harvest-proposal.md)。

海上捕魚已登記 lifecycle、persistence、services、narration 與四個手動故障頁。fixture 包含 v1 部分拖網、v0 舊版和缺魚群的矛盾完成狀態。`npm test` 收錄 [24 種流程與中斷](../src/missions/sea-fishing/domain/fishing.test.ts)、[返港樂句、休閒船與居民動線](../src/missions/sea-fishing/domain/harbor.test.ts)及[四尺寸投影](../src/missions/fishing-view.test.ts)。瀏覽器 CI 包含[正式滑鼠與觸控](../tests/e2e/fishing.spec.mjs)、[開發跳階](../tests/e2e/development.spec.mjs)、[語音](../tests/e2e/narration.spec.mjs)與 [PWA](../tests/e2e/pwa.spec.mjs)。實測範圍見[第十二關紀錄](sea-fishing.md)。

新增任務時，同步登記共用 lifecycle／persistence／services adapters、有效部分進度 fixture、任務差異表及適用瀏覽器入口。
檢查 [package.json](../package.json) 的 `test`：目前收錄 app、runtime、各關 domain、共用 missions 測試及修路根目錄測試；
**新關根目錄的 `*.test.ts` 不會自動收錄**，若新增此類檔案須調整 runner 或納入現有共用測試。
登記新 Playwright 檔案時也要核對 [正式設定](../playwright.config.ts) 的 `testMatch`；[開發設定](../playwright.dev.config.ts) 只跑 development spec。

## Node 與建置操作

使用 repository 要求的 Node 版本與 lockfile。先跑受影響測試，再依變更範圍執行完整檢查：

```sh
node --test src/missions/lifecycle.test.ts src/missions/persistence.test.ts src/missions/services.test.ts
node --test src/runtime/autosave.test.ts src/missions/road-repair/autosave.test.ts src/app/navigation.test.ts src/app/pwa.test.ts
npm test
npm run check
```

前兩行是可選的定位範例，不必在完整檢查通過後重複執行。`npm run check` 已包含 `npm test`，以該次實際 runner 輸出記錄總數。
TestClock 適合精準檢查 `interval - 1` 尚未寫入、再前進 1 ms 首次寫入，及取消後零寫入；不以真實 timer 的精準毫秒斷言代替。
時間測試不控制 rAF、performance.now、Web Audio 或真實 storage；這些仍需對應的整合與瀏覽器檢查。

## 各關預錄語音與 CI

截至 2026-12-03，選單十關共 151 個語音條目通過離線核對。`npm run check` 核對台詞、配音設定、觸發對應、WAV 母檔、Ogg Opus 發布檔與已保存的獨立轉錄證據。registry 測試會比對選關清單，缺少關卡、音檔或核對證據時 CI 會失敗。各關 cue、共用播放與生命週期測試涵蓋提示切換及離場清理。瀏覽器測試入口包含重播、靜音與正式 PWA 的離線播放。實際執行範圍及新增關卡清單見[語音指南](voice-narration.md)。

2026-12-12 新增農場後，十一關共 175 個條目，160 個已有核對紀錄。僅農場[清單](../src/missions/farm-harvest/voice-assets.json)中列入 `pending` 的 15 句暫時只警告。每句發布後立即納入檢查，其他關卡維持完整核對。`npm run voice:check -- --strict` 可核對全部缺項。

同日加入海上捕魚後為十二關 195 個條目，161 個已有核對紀錄。使用者同意另外只將[捕魚清單](../src/missions/sea-fishing/voice-assets.json)目前指定的 19 句列為待補，發布後逐句移除。嚴格模式仍核對全數。

2026-12-18 [農場 24 句已補齊](voice-narration.md#2026-12-18-農場補齊)。一般 CI 也會核對全部農場台詞，即使再加回 `pending` 也無法略過缺項。十二關中只有海上捕魚原列的 19 句可暫緩核對。

2026-12-25 [海上捕魚 20 句已補齊](voice-narration.md#2026-12-25-海上捕魚補齊)。一般 CI 現在核對十二關全部 195 句，並拒絕含 `pending` 的清單。使用批次盲轉錄時，另核對該句所在位置的母檔雜湊。

### 消防預錄語音與 CI

[domain/narration.ts](../src/missions/fire-rescue/domain/narration.ts) 是基本畫面提示及配音的共同來源，共 19 句；設定為 Gemini `gemini-3.8-flash-tts`／`Sulafat`、臺灣華語、溫柔適合幼兒。13 個階段、開場、閒置教學、剩餘救援對象及滅火完成／角色上籃的 cue 對應納入來源雜湊。成功回饋只在狀態轉換時觸發，操作中的其他短暫視覺回饋不逐幀朗讀。

1. 改台詞、聲線／語氣／讀音指令或 cue 後，執行 `npm run voice:generate:fire`。它只補錄來源雜湊過期或缺少的句子；可用 `npm run voice:generate:fire -- stretcher` 指定句子重新核對。API key 只從本機 `.env.local` 的 `GEMINI_API_KEY` 讀取，不進前端或 CI。
2. 生成後另送音檔給 `gemini-3.1-flash-lite` 轉錄。轉錄請求只有音檔、繁體逐字稿要求和一般遊戲背景（既有消防核對紀錄保留原消防背景），**沒有原台詞、讀音提示或期待答案**。有疑義時可明確指定 `VOICE_REVIEW_PROVIDER=openai npm run voice:generate:fire -- stretcher`，用本機 `OPENAI_API_KEY` 的 `gpt-transcribe` 複核；不會自動切換服務。配音始終使用 Gemini。
3. 比較前僅做 Unicode NFC 與移除標點／空白，不自動修正同音字、語助詞或繁簡。內容不同即失敗，候選保存在 `output/voice-candidates/<mission>/`，不更新正式 manifest；先辨認是配音錯誤還是轉錄誤辨，再補讀音指令重錄或獨立複核。候選來源及音檔雜湊相符時可重用，避免重複生成費用。
4. 通過後寫入 [voice-assets.json](../src/missions/fire-rescue/voice-assets.json)：台詞 SHA-256、含設定／cue 的 sourceHash、WAV SHA-256，以及綁定相同 sourceHash／audioHash 的轉錄模型、逐字稿、時間。已核對的母檔轉為 Ogg Opus，清單記錄發布檔的 opusHash，PWA 依帶有發布檔雜湊的 URL 預快取 Ogg。轉檔指令與保存位置見[語音製作指南](voice-narration.md#wav-母檔與-ogg-opus-發布流程)。
5. `npm run voice:check` 及 CI 的 `npm run check` 只讀本機檔案計算雜湊，核對句子完整性、WAV 與 Ogg 格式、兩份 SHA-256、OpusTags 的母檔標記、路徑／檔名與核對紀錄。**不連 API、不重錄、不自動更新 manifest**，不需要 CI secrets。錯誤注入測試在 [voice-assets.test.mjs](../scripts/voice-assets.test.mjs)；播放器／交接測試在 runtime narration 與 [fire-narration.test.ts](../src/missions/fire-narration.test.ts)，Scope 釋放納入共用 lifecycle。瀏覽器 CI 入口為 fire spec 的 narration 案例、development spec 的滅火／上籃成功回饋與重載案例，以及 pwa spec 的離線播放斷言。

雜湊保證已核對的來源與音檔沒有漂移，不是不可偽造的審核簽章；不要手改雜湊繞過核對。它也無法理解未改 cue 的場景語意變更，玩法／配置修改仍需人工確認提示是否適用。ASR 只輔助核對說了什麼，不能證明臺灣口音、聲調、溫柔程度或幼兒理解度；這些仍需實際試聽。較短的自動動畫旁白會念完再交接，操作提示則立即切換到目前目標。

## Codex 內建瀏覽器操作

互動與手動故障驗證使用 Codex 內建瀏覽器。先確認現有服務的來源／port，能沿用就不重啟；新增服務可用：

```sh
npm run dev -- --host 127.0.0.1 --port 5174 --strictPort
```

以下相對路徑在該 Vite 服務開啟，例如 `http://127.0.0.1:5174/tests/manual/effect-runtime.html`。
這些頁面只在開發服務使用，正式遊戲不載入測試替身。
runtime 故障頁使用實際 storage keys，應使用可丟棄的本機測試資料；storage／startup／autosave 頁以各次 run key 隔離進度。
保留來源、mode、關卡、配置、注入故障與觀察結果，勿只記「頁面成功開啟」。
依 [AGENTS.md](../AGENTS.md)，本機瀏覽器測試直接使用 Codex 內建瀏覽器，不必再詢問；不另外啟動或下載 Chrome／Playwright 瀏覽器。既有 Playwright 測試持續維護供 CI，使用者明確要求該套件時才在本機執行。

`dev=0` 表示正式遊玩／存檔模式，**不表示正式 build**。Vite 開發建置仍可能輸出 storage 與 startup 診斷；
音效解鎖警告另受關卡開發工具模式控制。Effect 的 `Mission failed` 可能在一般 console log，檢查全部等級與未處理拒絕，不只看 console.error。

### 資源、frame 與音效

入口：[effect-runtime.html](../tests/manual/effect-runtime.html)。每個案例重新載入後選關，按頁面說明設定故障再操作。

1. 正常進入、實際手勢、回選單；確認一個 canvas、離場後零 canvas，音效 context 關閉且沒有殘留工作。
2. 注入下一幀排程失敗；確認任務停止、清理完成、出現可回選單的錯誤畫面，沒有未處理拒絕。
3. 在首次手勢前設定同步或非同步 unlock 失敗；遊戲仍可操作，後續手勢可重試，pending 不重複建立 context。
4. 同時注入 audio close 與 diagnostic logger 失敗；確認其餘清理仍完成。
5. 消防另測水聲節點部分初始化失敗：首次回滾已建 filter，第二次手勢沿用同一 context 建立 source；離場釋放重建節點及 context。
6. 檢查「短音解碼」增量與[任務差異表](effect-usage.md#各任務差異)一致。同一關重複手勢不重複解碼。用「短音啟動」比對每次動作，另計消防循環水聲。例子可用列車滑門拖一半後重載，確認沒有舊音，全開、關閉各增加一次。消防與交通救援推入擔架後，滑入、後門合上各一次。轉運站交換校車與遊覽車順序，確認每次自動關門只增加一次。農場卸穀管實際轉出首次達 20% 增加一次，每次卸穀再增加三次。清潔隊翻桶、落料、桶蓋合上、液壓回程、空桶滾回各一次。以 `stage=recycling&cargo=3` 裝妥空瓶和鋁罐各增加一次。捕魚以 `stage=cast` 拋竿後，入水和浮標第二次下沉各增加一次。
   - 依[第四十二批的動作同步與跳幀處理](mission-design.md#第四十二批的動作同步與跳幀處理)核對七關。臨檢側門、兩種掛桶、第二袋及玻璃瓶各起音一次，完成時不重播。農場轉管在 20% 前後分別放手續拖。碼頭卸船線交換箱序，只有第二箱上車後的抽叉聲較晚。修路與山路在停穩前起煞。用[事件測試](../src/missions/sounds.test.ts)核對通車第 0.35 秒和漁港演出第 15.18 秒起略過路障聲和貓叫。
   - 依[第四十一批的時機、音量與跨關共用](mission-design.md#第四十一批的時機音量與跨關共用)核對 63 項調整。十二關各開一次、成功解鎖並等候解碼完成，合計 288 次短音解碼。用[事件測試](../src/missions/sounds.test.ts)比對每關的不同檔數、增益和速度，跨關共用的錄音在各自關卡分開解碼。山路小巴與農場曳引機的輕煞也按環境聲處理，旁白或其他短音尚未播完就略過。
   - 先解鎖再重設自動階段。修路第一塊碎料卸下時，第 0.25 秒降斗、第 0.80 秒落料，後兩塊沒有降斗聲。蓋房子牆板和屋頂在放置第 1.08 秒、樓板在第 1.11 秒起音。山路抬臂第 0.15 秒刮石，卸料第 1.08 秒碰斗，直接跳到落妥也只響一次。
   - 以[共用車門時間](../src/missions/vehicle-sounds.ts)核對關門前 85 毫秒起音。蓋房子完工第 11.215 秒、交通通車第 14.915 秒、臨檢第三車查驗第 4.515 秒、轉運站計程車上車第 4.015 秒各一次。從起音點前後續玩，核對未到起音點仍會播放，已過則不補播。
   - 依[第四十批的動作、距離與環境聲](mission-design.md#第四十批的動作距離與環境聲)比較前後排與近遠側。短音解碼每關只算一次相同錄音，特別核對交通救援的救護車、清掃車起步。
   - 修路翻斗三次，落料重音對準碰斗，壓路機減速時起音。蓋房子每格試澆到 15% 後放手再繼續。山路只有第一鏟會響抬斗聲，遠側較輕。兩趟回程第 1.02 秒降斗，只有第一趟第 2.55 秒另響松風。山路與清潔隊清掃都可中斷續做，刷過空地不再響。
   - 對照[十二關的動作、遠近與環境聲](mission-design.md#十二關的動作遠近與環境聲)。先解鎖再切換階段。修路等運料車進場依序聽樹葉和煞車，兩種山路順序核對第二種機具的松風及鏟裝機的進場輕煞。蓋房子兩趟建材車到位即煞，交給吊車時不重播。消防接人或貓先輕靠，再扣穩。
   - 交通救援兩種派車順序都只在第二輛拖吊車進場響鳥鳴。跨側捲索與後輪上板都較快。用[事件測試](../src/missions/sounds.test.ts)核對通車時計從第 0.95 秒跳到 12.55 秒只響計程車開門、跳到 13 秒保持安靜。臨檢裝載要聽見落板、扣鉤、捲索各一次。
   - 碼頭裝船分開空叉升起和高叉承重，卸船在抬升起點響一次。公車下客第 4.25 秒只響最後一人的鞋底聲，跳至 4.45 秒略過。第 5.10 秒放箱，第 5.30 秒才收門。行李箱和垃圾桶各試微移、拖出後反覆越線只響一次、取消、重載續拖與直接送達。清潔隊先聽垃圾車離場引擎再聽樹葉。手動試後排關門、田間兩種割稻順序與載草車起步、拖網船靠岸。
   - 依[機具交接、進站與前後排音量](mission-design.md#機具交接進站與前後排音量)先解鎖再重設階段。臨檢 `tow-arrival` 一聲樹葉，房屋 `delivery-one` 一聲鳥鳴，`delivery-two` 改聽一聲樹葉。碼頭在卸船線吊車或裝船線堆高機先離場時響一次岸浪，第二台離場不響。靜音跨過之後不補播。
   - 轉運站切換 `companion=school` 與 `companion=coach`。`transfer-entrance` 依序聽到樹葉、大型車輕煞與計程車輕煞。`coach-entrance` 只響另一台大型車的輕煞。校車在兩段分別於第 2.89、2.79 秒起煞，計程車在雙車進場第 5.76 秒起煞。手動拖到載客區則等車停妥才響。
   - 山路 `load-soil` 交換先鏟的土堆，交通 `hook` 用平板拖吊車分別扣兩台車，列車 `exit` 比較前後排離站。遠側較輕，取消和續玩不多響。列車前排捷運和輕軌分別用 88% 和 100% 增益。捕魚 `tow` 連拖兩群，第一聲快而輕，第二聲維持原音。兩次入網只解碼一份，全關 32 檔。
   - 依[離場環境音與機具遠近](mission-design.md#離場環境音與機具遠近)先解鎖再重設階段。山路 `dozer-exit` 等推土機倒退轉向，起步比 `excavator-exit` 的挖土機稍慢、稍輕。兩車共用一次解碼，山路共 24 檔。
   - 捕魚 `lower` 在遠近兩處實拖方網，入水與魚群游入各一次，遠側都較輕。`net-unload` 到下一艘船進場依序響繫纜、落籃、拍岸及捕蟹船推水。靜音跨過離岸後再開聲不補播。
   - 農場分別交換收割和捲草順序，割台升降、後蓋開合都在遠排較輕。消防 `rescue` 交換接人、接貓順序，接貓時靠窗、扣穩和下降都較輕，落地的音量不變。完成一趟後重載，僅剩的對象能再觸發一次下降聲。
   - 依[車輛交接與遠處作業](mission-design.md#車輛交接與遠處作業)先解鎖再重設階段。農場 `flat-in` 到 `pick` 依序響鳥鳴、平板車與夾草機停車聲。清潔隊兩種接棒順序都從 `sweeper-departure` 核對收刷與起步，車走後 `celebrate` 第 0.75 秒只響一次鳥鳴。另一次靜音跨過三聲再開聲，不補播。
   - 交通救援 `reopen` 依序響警車起步、樹葉、鳥鳴、第 11.76 秒計程車輕煞、開門、關門及起步。以[事件測試](../src/missions/sounds.test.ts)確認跳到停妥後不補煞車聲。消防 `roof-fire` 先短暫擦過火苗，熱度仍達 95% 時不響水花。繼續噴到首次低於 95% 才響一次。重載半滅的火點再噴至熄滅，只增加蒸氣聲。
   - 碼頭兩方向比較船端與岸端，卸船取貨、裝船放索較輕。吊高再橫移的長程放箱，第 0.85 秒響絞盤，短降沿用原時機。卸船後把兩箱送上平板車，每箱各響取貨、液壓升叉、落座、抽叉。從 `arrival` 等到客船通過中點，先響海鷗再響尾浪，等到客船遠去再聽一次岸浪，等待重玩不循環。
   - 依[收尾演出與操作遠近](mission-design.md#收尾演出與操作遠近)先解鎖再切換階段。山路 `reopen` 等小客車通過聽松林風，第 10.35 秒小巴輕煞、第 11 秒山鳥鳴叫。轉運站 `coach-departure` 分別讓校車與遊覽車最後離站，揮手時樹葉、走回時鳥鳴各一次。捕魚 `complete` 比較三種遊船配對，依序核對第一艘尾浪、孩子看魚時的岸浪（完成後約 10.87 秒）、螃蟹揮螯、小貓抬頭與第二艘尾浪。減少動態時五聲都略過。
   - 列車 `stage=departure&visit=3` 從末班車離站起算，依序核對第 4.05 秒維修車入鏡輪響、第 6.25 秒煞停、第 8.70 秒鳥鳴和第 10.90 秒貨運列車煞停。第 3.80 秒不再響樹葉。跳幀時略過已過期的聲音，保留當下事件。另一次關閉音效，等貨運列車進場再開聲，應只增加後一聲。提前回選關不再播放。
   - 農場交換夾取順序，`clamp` 和 `clamp-last` 都只有遠排較輕。捕魚 `gather` 遠側較輕，拖網魚苗聲不變。蓋房子兩層後牆放索和落座都較輕。碼頭 `load-ship` 連放兩箱，第一箱甲板聲稍快、稍輕，第二箱接收腳，整關解碼 25 檔。卸船裝車仍需分辨車架回震和木板下沉。
   - 依[通車與返家的聲音](mission-design.md#通車與返家的聲音)檢查修路 `traffic` 第 0.15 秒路障、第 3.35 秒樹葉與第 6.65 秒鳥鳴。蓋房子 `complete` 依序核對鳥鳴、家用車輕煞、開門、第 10.10 秒一聲落地和關門。無寵物才在第 12.70 秒響樹葉，有寵物則等轉身聽貓或狗，貓較輕。整關解碼 22 檔。先解鎖再重設階段，切換家庭和工地配置，每局仍只開、關各一聲。靜音跨過起音點再開聲不補播，提前回到選關應立即停止。
   - 捕魚先解鎖再切到 `crab-unload`，依序核對繫纜、蟹籃落架、捕蟹船離港的海鷗及拖網船進場的尾浪。升網船 `net-in` 第 0.55 秒起浪，確認比捕蟹和拖網早 0.10 秒。農場 `park` 拖稻穀貨車到位，氣煞比 `flat-in` 載草車稍快、稍輕，同關只解碼一份。
   - 依[位置和順序](mission-design.md#依位置和順序調整既有音效)切換農場先捲的排，檢查 `roll`、`roll-last` 都在首次觸地響一次，遠排較輕，第二捲稍快且較輕。房屋兩層都比較前後牆，後牆較輕，屋頂輕扣要在收腳前結束。屋頂火熄滅的蒸氣聲比地面輕。路錐左右換序，第二支較輕且接快門，取消不響。
   - 依[共用音效與母檔保存](mission-design.md#共用音效與母檔保存)核對各組動作。比較臨檢巡邏警車與偵防車停妥、公車與遊覽車停妥及起步、山路空車與碼頭空車氣煞、兩關吊鉤扣合。只有碼頭空船繫纜比升網船快，拖網船較慢。重複解鎖不得增加解碼數。
   - 依[既有素材的力度與遠近](mission-design.md#既有素材的力度與遠近)比較修路三次撬起瀝青、蓋房子的牆板與樓板或屋頂掛鉤、山路兩趟推石與四段刷砂、清潔隊四段掃葉。交通救援慢掃九處碎片至多三聲，第九片較輕、較快，一次跨多處只取最後跨過的落點。農場交換割稻及捲草順序，比對遠近排音量。每排割至 90% 時最後一聲較輕。
   - 列車 `stage=entrance` 比較 `visit=0` 與 `visit=2`，只有第二組進場可響樹葉聲。另從 `stage=exit&visit=1` 拖第二班離站，確認加速後的樹葉聲在進場途中響起，還沒進入選車階段。捕魚 `skiff-home` 的拍岸聲在繫纜之前。分別靜音跨過觸發時間，恢復時不補播。
   - 依[自然環境短音](mission-design.md#自然環境短音)檢查農場 `align` 的稻穗聲、`truck-in` 的鳥鳴與 `tractor-in` 第 1.45 秒的輕煞（無鳥鳴），山路 `truck-arrival`、`sweeper-arrival`，碼頭兩方向的 `departure` 不再於第 2.20 秒疊岸浪，`arrival` 的海鷗和客船遠去的岸浪仍保留。轉運站 `transfer-entrance` 和清潔隊 `sweeper-entrance` 各一聲樹葉聲，後者另有展刷聲。
   - 捕魚 `net-home` 繫纜前留白，`crab-home` 仍先響水聲。`hoist` 魚苗離網先於整網落籃。減少動態效果時略過稻田風聲與魚苗聲。旁白載入、播放或動作聲尚在播放時環境音可少一次。用[短音測試](../src/runtime/audio.test.ts)核對略過、淡出及不補播，手動另比對靜音跨過起音點與回到選關。
   - 依[警用車與工作車的停車和起步](mission-design.md#警用車與工作車的停車和起步)，比較臨檢 `setup` 和交通救援 `police` 的巡邏警車停妥聲。兩關警車起步與計程車放行要能分辨。臨檢拖吊車到位先響回收車氣煞，半秒後才響斜板。交通救援托輪車停妥沿用回收車的氣煞和金屬輕碰，速度較慢，平板車只響斜板。
   - 比較山路空金屬車斗、碼頭與農場空平板車，三者都沒有載貨聲。碼頭兩方向的吊車收腳後才響起步聲，比修路壓路機稍慢。農場兩種收割順序各檢查 `dock` 抬割台後轉彎、`combine-out` 收管後駛離、`tractor-out` 收蓋後起步。靜音或續玩已過的時機都不補播。
   - 依[裝載進度與材質重量變化](mission-design.md#裝載進度與材質重量變化)，修路換順序清三塊，第二、三塊互碰各響一次，第三塊較低、較輕。山路交換工序，第三顆一律石碰石，第二斗一律細沙聲。
   - 碼頭裝船和送進城都交換箱子順序，落岸聽箱面，第二箱上船或上車聽承載變化，抽叉和收腳仍各自出聲。蓋房子比較四片牆板和樓板、屋頂，後兩種放索才用載重捲筒聲。
   - 農場卸穀三陣都要響，最後一陣較輕。兩捲草落座各一次，共用碼頭車板聲，第二捲較低。小艇比較 `land` 和 `land-last`，第二尾降至 84%。拖網比較兩群入網。確認後段聲音只在落點響一次，靜音跨過或從落點之後續玩都不補播。
   - 依[工程車收工交棒與載重停車聲](mission-design.md#工程車收工交棒與載重停車聲)，比較修路運料車、蓋房子砂石車和山路空砂石車停妥，只有前兩者帶砂石聲。蓋房子第 0.65 秒、山路第 1.63 秒開始煞車，停妥不再響。清潔隊依序拖完 `garbage-arrival`、`recycle-arrival`、`food-arrival`，中途放手安靜，到位各響一次，交換接棒順序再核對。
   - 修路挖土機和壓路機等出入口開妥才起步，返回通車另有路障聲。山路直達 `dozer-exit`、`excavator-exit` 和 `loader-exit`，核對倒退後換向、挖土機與鏟裝機起步。農場 `retreat` 只響下降，`loader-out` 另有轉正後加速。靜音跨過離場時機再開聲，不補播。
   - 依[漁船靠岸與碼頭載重差異](mission-design.md#漁船靠岸與碼頭載重差異)，先解鎖再切換捕魚的 `skiff-unload`、`net-unload`、`crab-unload` 和 `unload`，繫纜與整籃落架各一次。比對三種繫纜素材、升網船和拖網船的速率差異及三種落架聲。靜音跨過落架再開聲不補播。
   - 碼頭從 `stage=boat&direction=load` 和 `direction=unload` 分別拖船與平板車到位，比對空船配載貨車、滿載船配空車。滿船繫纜增益 84%，仍比空船的 64.8% 響。只有裝船在 `crane-ready` 展腳。兩方向的 `crane-exit` 都先收腳再起步。`ship-transport` 送走滿載船只響一次，`transport` 送貨先響空船，0.9 秒後再響載貨車。蓋房子兩趟送貨各在停妥時響一次載貨停車聲。
   - 依[客車辨識與工作車離場](mission-design.md#客車辨識與工作車離場)檢查轉運站，分別用 `companion=coach` 和 `companion=school`。比對公車、校車、遊覽車、計程車停妥與自動離場各一聲。調換接送順序，末班車依車種選聲。臨檢用 `stage=inspect` 交換計程車與載貨平板車先後，兩車放行各一聲，只有載貨車帶貨箱回震，第三輛只開關門。靜音跨過放行再開聲，不補播。
   - 交通救援 `sweeper`、山路 `sweeper-arrival` 比對停妥時的刷架聲，清完後在自動離場第 0.55 秒和第 0.20 秒分別響風機加速。消防 `stowing` 收水帶、收梯和車隊離場共三聲。蓋房子 `concrete` 斷流後再聽起步，和空平板車音色不同。
   - 依[清潔隊車種與農機作業細節](mission-design.md#清潔隊車種與農機作業細節)比較 `stage=food-dock` 和 `stage=bin-dock`。推到掛架確認後，前者開蓋、扣合兩聲，後者掛妥只響扣合，推桶離開原位的輪聲另計。三輛收運車分段拖到出口，依車種核對垃圾車車廂回震、回收車短柴油聲和廚餘車低轉聲。交換順序後，只有較晚進場的回收車或廚餘車在進場第 1.70 秒響樹葉，跳到 1.85 秒就略過。
   - 農場 `haul` 首次前進一聲，放手續拖不再響。`turn` 抬割台、轉彎、降割台各一次。`tractor-turn`、`tractor-out` 各先收蓋，再分別響轉彎和離場。交換草排順序，`carry`、`carry-last` 中只有遠排一趟首次跨過 8% 時響引擎，放手續拖不重播。兩趟到車邊才響抬臂，草捲落座另響。靜音跨過抬臂再開聲，確認不補播。
   - 依[工程車辨識與施工材質細節](mission-design.md#工程車辨識與施工材質細節)核對修路挖土機自身進場第 0.36 秒、山路挖土機進場第 1.66 秒各煞車一次，挖斗復位不重播。修路撬起舊瀝青和落斗分開，運料車放平、空車駛離、壓路機停穩依序各一次。山路 `stage=sweeper-arrival` 先響山鳥再響引擎降轉與刷架聲，開始清掃才有刷砂聲。
   - 蓋房子砂石車放平後才響空車加速。水泥三區各在首次達 15% 時響一次，最後全滿才有一次斷流，續玩後再聽水泥車離場。四面牆各響一段落座與插銷。第一趟空平板車等樓板，第二趟等吊車收腳後才響。碼頭兩方向核對吊鉤扣合和放索，取消吊掛保持安靜。
   - 依[消防救援與拖吊設備](mission-design.md#消防救援與拖吊設備)核對消防車停穩。地面和屋頂四處火點在熱度首次低於 95% 和熄滅時各響一次，放開再噴或續玩不補水花。`roof-reach` 空籃靠屋簷增益 59.04%，返回無聲。居民與小貓分別接穩、下降、落地，收水帶、收梯後兩車共響一次加速。
   - 交通救援 `stage=tow-arrival` 核對平板車斜板落地和托輪車停穩各一聲，交換出場順序。臨檢 `stage=transport` 半途放手不響，護送完成才響偵防車起步。`stage=tow-load` 先聽斜板落地，再聽第 1.30 秒鋼鉤和第 1.58 秒捲索。
   - 依[水下捕撈與碼頭裝卸](mission-design.md#水下捕撈與碼頭裝卸)核對捕魚 `stage=lower` 與 `stage=pot`，入水、魚群入網或蟹腳碰籠各一次。用 `stage=tow` 分段拖過兩群魚，第一群後停手再續拖，兩群各一次。確認反向拖動、續玩與解除靜音都不補播。
   - 碼頭切換裝船和卸船，分別用堆高機、吊車把蘋果箱與積木箱放到岸上，交換先後比對落岸聲。從岸上裝車的兩件各響一次升叉聲，裝船方向送到岸上時，第 0.50 秒降叉、第 1.00 秒落箱各響一次。交通救援 `stage=sweep` 清完最後一區，先響碎片聲，再響一次清掃車加速。
   - 依[裝載重量與機具作業細節](mission-design.md#裝載重量與機具作業細節)核對修路第一塊瀝青帶空斗共鳴，第二塊碎料互碰，第三塊仍有互碰聲且較輕。比較修路填砂與蓋房子鋪底，壓路機進場減速另加一次。山路 `stage=push` 第一趟換位才響履帶，`stage=load-soil` 交換工序，比對先覆石再細沙和兩斗細沙。`stage=sweeper-exit` 加速與移開路障各一次。
   - 清潔隊 `stage=bags` 交換兩袋順序，第二袋都先軟碰，壓縮第 0.78 秒才響壓板。比對 `bin-tip`、`food-tip`，乾料聲較輕。合蓋和液壓回程後，一般桶第 2.82 秒滾回，廚餘桶第 2.70 秒滾回並帶車頂蓋輕扣。農場 `turn` 先抬割台再放下，`dock` 只抬起。兩次滾出草捲後，`tractor-turn` 與 `tractor-out` 各響一次收蓋聲。
   - 依[車門辨識與載人離場](mission-design.md#車門辨識與載人離場)核對列車 `stage=door` 的四班車。半開取消後續拖到全開，整列只加一次。乘客走完、開始自動關門再加一次，區間車和輕軌共用開門聲，輕軌速度 108%，音量略高於後排區間車。關門仍核對高鐵氣密、區間車氣動、捷運電機與輕軌滑輪。轉運站交換校車和遊覽車次序，校車開妥、上車第 3.3 秒收合各一次，和公車折門分開。
   - 消防和交通救援從 `stage=boarding` 推入擔架，核對鎖定、後門關妥、送醫起步各一次。臨檢 `stage=tow-load` 拉緊固定帶後，`depart` 第 0.55、2.4、4.4 秒依序響載重平板車、巡邏警車與留守重機起步。交換選車與方向，同階段第 6.20 秒輕響一次路障，第 8.20 秒響樹葉，直接跳至第 8.40 秒就略過葉聲。靜音跨過起音點再開聲，確認不補播。
   - 依[貨物質感與機械收尾](mission-design.md#貨物質感與機械收尾)比對碼頭與漁船繫纜聲。碼頭 `stage=forklift` 切換裝船與卸船，車上取貨在托起時響，地面取貨在起抬時響，音量乘 84%。每件落座後再有一次抽叉聲。捕魚比對 `tip` 和 `hoist`，另查 `crab-unload` 先繫纜再落架，只有蟹籃帶殼聲。
   - 蓋房子 `gravel` 進場減速時響一次，取消抬斗不重播。農場三陣卸穀後依序響收管和收割機駛離聲，`retreat` 與 `loader-out` 各在空夾具開始下降時出聲。清潔隊兩種接棒順序都要保留最後一段掃葉和隨後的收刷聲。靜音跨過起音點，解除後不補播。
   - 依[停妥與載重起步](mission-design.md#停妥與載重起步)檢查修路 `stage=haul-away`。清運車載重離開後，運料車進場第 0.89 秒起煞，停妥和取消抬斗時不再響。山路核對空車進場、兩趟鏟裝機停妥和滿載離場。清潔隊用 `garbage-exit`、`recycle-exit`、`food-exit` 分段拖曳，轉入自動離場各響一次，清掃車等收刷並回到車道後才響引擎。
   - 臨檢偵防車與拖吊車各自停穩，對照降轉輕煞和煞車洩氣。轉運站依實際車種比對大型客車與計程車的停車及離站聲。消防車、清掃車和兩關救護車分別停妥，救護車輕煞應先於後門聲。
   - 依[機械受力與工具操作細節](mission-design.md#機械受力與工具操作細節)核對修路載重抬斗先於落砂。山路 `stage=truck-arrival` 兩種工序各停妥一次，`load-soil` 對照滿斗翻轉和空斗下降。清潔隊兩種桶的轉軸聲相同，落料聲各異。
   - 蓋房子 `stage=concrete` 三區各澆到 15% 出聲，全部澆滿後只在起步時加一聲。吊車取件要聽到扣鉤和繃緊，碼頭兩方向另比對載重放索。農場核對兩排刀排下降與 `secure` 兩條束帶共一聲。轉運站公車和校車半開無聲，全開各一聲，與折門收合及偵防車滑門音色不同。
   - 依[載重、車種與材質變化](mission-design.md#載重車種與材質變化)核對修路落砂後先鋪瀝青再放平空斗。山路分別用 `stage=excavate` 和 `stage=excavate&workOrder=soil-first` 比對前兩顆大石落在金屬或鬆土的差異。農場 `stage=unload` 第一陣帶空斗共鳴，接著兩陣較柔和。清潔隊 `stage=sweeper-entrance` 兩刷展開共用一次液壓聲，速度為翻桶回程的 112%，同關只解碼一份，離場收折另響一次。
   - 交通救援 `stage=reopen` 第 1 秒巡邏警車起步一次。第 9.6 秒聽鳥鳴，接著計程車開門、關門與起步各一次。捕魚四艘漁船和碼頭兩種載重分別核對推水聲。空貨船與拖網船共用錄音，空船稍快、稍輕，在平板車起步前結束。拖到半途續玩不補播。
   - 依[救援機械與車門細節](mission-design.md#救援機械與車門細節)比對消防展梯和收梯。兩關 `stage=stretcher` 共用工作籃短煞，消防在接人動畫第 0.11 秒起音，交通在擔架就位時響。居民躺妥各響一次，再推上車核對滾輪和後門。交通救援平板車掛鉤、捲索、後輪上板、平板回升與束帶共五次，托輪車扣輪、抬架共兩次。
   - 臨檢用 `stage=inspect&inspection=2` 確認第三輛車開妥和關妥各一次。偵防車側門全開、兩人上車後滑回的聲音要能區分。拖吊捲索後另核對後輪、平板回升、束帶、拖吊車、巡邏警車及留守重機先後起步和撤收路障。轉運站計程車門半開不響，全開才有把手聲。公車、校車收合各一次，遊覽車只響行李艙聲。
   - 依[材質差異與機械復位](mission-design.md#材質差異與機械復位)檢查房屋的牆、樓板與屋頂，安裝完成各一聲，屋頂裝好後才有收腳聲。碼頭依序比對岸上、船甲板和平板車落座。山路鏟斗倒土後先退回，下降途中才有回油和連桿聲。農場 `stage=flat-in` 在平板車進場第 1.66 秒響一次煞車，夾草機進場第 1.51 秒另響一次降轉。
   - 列車用 `stage=approach&direction=city`，依序切換 `visit=0` 到 `3`，比對高鐵、區間車、捷運和輕軌的停靠聲，車門半開後續拖至全開只響一次。捕魚比對小艇單尾與升網、拖網整批落籃，每次接觸只增加一次啟動。
   - 依[車輛細節與工具操作](mission-design.md#車輛細節與工具操作)核對臨檢與交通救援的巡邏警車輕煞，臨檢選定的重機另有收油聲。交通救援兩種拖吊車在 `tow-exit` 半途放手安靜，拖到出口才響一次。平板車有車板回震，托輪車改用壓路機的低轉聲。
   - 消防工作籃接穩、載重下降與落地各一次。兩關救護車都先輕煞停穩，兩扇後門打開共計一次啟動。轉運站交換車序，遊覽車雙門全開合計一次，艙蓋止擋聲 61.2%，行李箱滾輪 78%，放妥 100%。計程車正式離站才有起步聲。
   - 修路壓路機兩趟到端點各一次，回程音色不同。清潔隊比對手提垃圾袋、一般桶及廚餘桶。海上捕魚在 `stage=haul` 收網，捲筒共用拖吊捲索聲，速度 95%，與魚落籃各一次，靜音重做、恢復音效後都不補播。
   - 依[列車與材質辨識](mission-design.md#列車與材質辨識)檢查列車 `stage=exit&direction=city`，切換 `visit=0` 到 `3`，應依序聽到高鐵、區間車、捷運和輕軌各一次。比對清潔隊落葉、交通救援碎片與山路細砂，重掃同一區不響。農場兩捲都在夾具鬆開時響，最後一捲另聽束帶。
   - 警察 `stage=depart` 在路障移動時增加一次。碼頭先解鎖再切到 `forklift-exit`，卸船只響一次堆高機，裝船先響空平板車再響堆高機。捕魚提籠先聽濕繩與籠框，再聽蟹殼落籃，四艘船靠岸各有一次整籃落架。
   - 依[車輛個性與材質細節](mission-design.md#車輛個性與材質細節)檢查山路兩趟推土各三段、鋼斗抱石和大石落斗各一次。蓋房子 `concrete` 進場只轉一小段。轉運站比對計程車和大車停妥。消防比對居民與小貓落地。清潔隊回收兩件後另有一次關側板。
   - 農場 `align` 和 `turn` 接近結束、割台下降各一次。捕魚 `unfold` 展網一次，放到水面再一次。警察關只有第三輛受檢車在駕駛下車後響關門聲。可先解鎖音效並等解碼完成，再用直達階段核對自動動作。
   - 依[機械歸位與作業收尾](mission-design.md#機械歸位與作業收尾)檢查修路和蓋房子的空車斗，未倒料放手不響，倒完放平只響一次。修路和山路只在最後通車時響路障。消防收水帶先於收梯。兩關救護車停妥後各有雙扇後門開啟聲。交通救援兩個路錐都放好才響快門。
   - 碼頭兩方向及漁船靠岸繫纜各一次。農場 `stage=bale` 分段拖曳，後方拾取輪吃進稻草才響。列車自動關門依車種只播一聲。比對清潔隊空桶晃動與轉運站行李箱的滾輪聲。
   - 依[材質與工具辨識](mission-design.md#材質與工具辨識)核對音色和起音點。交通救援掛車後，平板車拉索、後輪上斜板、第 3.8 秒平板回升、綁妥各一次，托輪車第 1.24 秒起音，對準第 1.30 秒扣輪，再在第 3.6 秒抬架。警察關用 `stage=tow-load` 檢查拉索、後輪上斜板、第 4.7 秒平板回升、固定帶，駛離時不補播。
   - 捕魚分別從 `lift`、`pull`、`haul` 操作到完成，工具聲和入籃聲各一次。用[事件測試](../src/missions/sounds.test.ts)區分方網瀝水、蟹籠出水和拖網捲筒，並確認只有蟹籠對應蟹殼落籃。
   - [車輛與機械](mission-design.md#車輛與機械)可用列車 `stage=exit`，拖一半放開不響，完成離站增加一次。清潔隊 `stage=bin-lift` 升到頂後依序翻桶、落料、合蓋、液壓回程、滾回，共五次。交通救援 `stage=hook` 接妥後，依拖吊車型等待捲索或抬架。救護車在 `stage=ambulance` 進場，消防第 0.35 秒、交通救援第 0.45 秒各增加一次，交通後車道增益 85%。另查消防 `dispatch` 的消防車進場聲為 82%。需先解鎖並完成解碼，逾時不補播。
   - [材質細分與工具操作](mission-design.md#材質細分與工具操作)可用清潔隊 `stage=recycling&cargo=2` 比較紙箱和報紙，`stage=food-lift` 核對翻桶、落料先後。消防 `stage=hose` 接管第 0.40 秒起音，第 0.45 秒貼合，消防和交通救援 `stage=boarding` 自動滑入後只增加一次，鎖扣要對上擔架就位。捕魚 `stage=lower` 用方網拍水，`stage=set` 用拖網入水，`stage=pot` 用蟹籠沉水，均不疊加小水花。另查山路 `stage=load-soil`、碼頭 `stage=forklift` 及列車 `stage=approach` 的首次鏟料、托起與停妥。
   - [物件接觸與材質](mission-design.md#物件接觸與材質)可用轉運站 `stage=luggage`。行李箱貼地移離原位達 0.18 單位才響一次，放手不響。從半途續拖到行李艙並放妥再增一次。清潔隊 `stage=bags` 兩袋落妥和壓縮共三次。碼頭兩方向都要核對岸上與車船的不同落座聲。農場草捲和捕魚入籃要對照畫面檢查首次接觸，回彈與收網不再增加。
   - [動物反應](mission-design.md#動物反應)可用消防 `stage=rescue` 測小貓落地，另用農場 `stage=dispatch&pet=cat` 與 `pet=dog` 比對平板車出發，貓叫聲調至 72%，狗叫聲維持原音量。捕魚 `stage=complete` 需先以手勢解鎖，首度聞魚抬頭時增加一次。待機、重載過去的動作或減少動態的靜態結尾都不重播。
7. 總靜音時操作、重開、切到背景及恢復都不補播舊事件。分開驗證單關配樂開關和總靜音。實際試聽時分別核對動作聲單獨播放和旁白、配樂同時播放，記錄裝置與輸出方式。

頁面提供 contexts、source／filter、close、warning、未處理錯誤等計數；以同次案例的增量判斷，勿混用前一輪累積值。
音效 API 成功與節點回收不等於實際可聽輸出已驗證。

### 存檔與恢復

入口：[effect-storage.html](../tests/manual/effect-storage.html)。選任務、正式／開發模式、fixture 與故障後套用，兩種 mode 分別驗證。

- 有效部分快照保留進度／貨物／配置，解除舊手指與未提交停留；legacy、破損 JSON、Schema 或 domain 矛盾輸入安全開新局。
- storage getter、get、set、remove 與唯讀故障各有案例；確認 optional fallback、typed 診斷、記憶體新值優先及刪除遮蔽。
- 操作後觸發 pagehide，立即讀取寫入計數／快照，確認不靠 timer 或 Promise 才完成；再檢查正常 reload 與從選單重開的差別。
- remove／readonly 案例需實際回選單再選同關，確認有刪除嘗試且開新局；只有載入與 pagehide 不會觸發刪除。唯讀時磁碟可仍是舊進度，畫面須使用新局記憶體。
- set 失敗可測同頁導航恢復記憶體，不能把整頁重載後仍續玩列為保證。重訪記憶體時以 hash 切到別關再切回，與「經選單開新局」分開；Schema 增加必要欄位時同步調整 fixture，不能用預設值掩蓋舊格式。
- 列車轉乘另有輕軌出發剩 25%、剩 1% 及已到終點的目前版案例：重載後短距離可續拖，已到終點可用新手勢放手接續；取消本身不能提交。混合入場的有效部分門使用 `hsr-tram`。

### 組裝、追蹤與導航

入口：[effect-startup.html](../tests/manual/effect-startup.html)。正常、scene／connect／storage 故障及正式／開發模式分別套用。

- 對照 [任務差異表](effect-usage.md#各任務差異) 檢查六／七階段、mission、startupId、mode 與 outcome；平行階段不加總成總時間。
- 啟動故障保留型別／cause，清理後回報；storage 可選失敗不變成啟動失敗。啟動成功後的 frame 故障標為 runtime-or-cleanup。
- 快速 A → B → C、回選單及延遲 audio close，最新畫面須等先前清理；取消的舊 import／audio Promise 不可晚到掛載或產生未處理拒絕。
- 有 HMR 相關變動時，對自己的可還原 source 修改觸發 HMR，確認同局、單一 canvas、舊 worker 停止；不覆寫其他人的改動。

### 自動存檔

入口：[effect-autosave.html](../tests/manual/effect-autosave.html)。選任務與 mode 後套用；使用頁面提供的凍結 rAF、hidden、quota、切關、pagehide、clone／frame 故障控制。

- 凍結 rAF 後觀察約 2.6 秒，frames 不增但定期存檔仍增；實際寫入次數受週期起點與瀏覽器節流影響，不斷言固定次數。
- hidden 後定期寫入停止；隱藏事件本身的一次同步保存要與定期存檔分開計算。pagehide 也須立即保存。
- storage quota 失敗仍可遊玩；clone 或 frame 未處理失敗結束任務，兩項工作都停、canvas 清空且只回報一次任務失敗。
- 快速切換其他關卡再返回，先以遊戲手勢建立 AudioContext，頁面會額外等待 close 600 ms 以放大競態。等待第二次本關 success 摘要再操作；close 計數增加時可能仍在等待，不能只憑舊 canvas／按鈕仍存在判定已重入。確認最大畫布為一、舊 worker 沒有續寫。
- 回選單後再取一段時間樣本，writes／attempts／frames 不再增加，沒有 pending frame 或重複 worker。

### PWA 註冊

入口：[effect-pwa.html](../tests/manual/effect-pwa.html)。使用 recover／exhaust／security／late 案例，以及已載入／等待 load 狀態。
頁面替換 register，執行真實註冊控制器；**不會註冊測試 service worker**。

- waiting-load 狀態未送 load 時零次嘗試；可恢復網路錯誤按 1／2 秒間隔、最多三次，非網路錯誤不重試。
- pagehide 在 load 等待或 backoff 時取消後，不再註冊／重試；未完成 register 晚到拒絕不產生未處理拒絕或過期警告。
- 最終失敗只警告一次且不阻擋遊戲；必要時使用頁面約 3.6 秒的觀察窗口，實際 timer 可較晚。
- Workbox 另以正式建置驗證。使用全新來源，讓一個語音檔回傳首頁內容，確認只出現「重試離線下載」。恢復檔案並重試，等到「全關可離線玩」。模擬快取遺失一個語音檔，重新載入後應只補回缺項。
- [PWA 套件](../tests/e2e/pwa.spec.mjs)依 [samples](../src/runtime/audio.ts) 核對每個短音只有一份帶雜湊的 `assets/*.ogg`。離線讀取後用 Web Audio 解碼，檢查單聲道及音長。核對 198 個發布短音與 [242 個 WAV 母檔](../src/runtime/audio.test.ts)，其中 44 個只保留母檔，包含第四十一批整併的 9 個。短音和旁白的 WAV 母檔都不進入正式快取。
- 停止預覽伺服器，重開首頁及帶查詢參數的入口，逐一進入尚未開過的關卡、重載並返回選關，確認已發布的提示、配樂與語音 Range 回應。
- [更新單元測試](../src/app/pwa-updates.test.ts)核對首次安裝、前景與重連檢查、重複事件、失敗、逾時和離場取消。[PWA 瀏覽器套件](../tests/e2e/pwa.spec.mjs)在同一來源替換 worker，確認舊關卡仍可操作，返回選關才顯示「立即更新」。另開遊戲分頁時應先提示關閉，關閉後停止來源再重試，確認新版接管、只重載一次並恢復「全關可離線玩」。

## 正式建置與實際遊玩

先建置再開 preview；以 Codex 內建瀏覽器確認選關、受影響互動、部分工作 reload、離場及快速切關。
舊 service worker 可能仍供應前版入口；核對載入的 script hash 與本次 `dist/index.html`，記錄是開發服務還是新版正式輸出。
只在本機測試來源處理快取，不把開發 `dev=0` 的結果當成正式 bundle 驗證。

既有自動化仍供 CI 與重現使用，依改動選取案例；不要因改用內建瀏覽器而移除：

```sh
npm run build
npm run test:e2e -- sanitation.spec.mjs --project=desktop-mouse
npm run test:e2e
npm run test:e2e:dev
```

正式設定預設自行啟動 port 4173 preview，開發設定啟動 port 5174；避免與已使用的服務衝突，不能任意終止其他工作。
實際 iPad／Android 觸控、可聽音訊、冷啟動與長時間效能須另外記錄，滑鼠／觸控模擬不代替硬體驗證。

## 核對現況與記錄結果

每次變更先核對 [維護清單](effect-usage.md#維護與新增關卡清單)。來源盤點時：

1. 依 [AGENTS.md](../AGENTS.md) 判斷是否先用 CodeGraph；沒有 `.codegraph/` 就以 `rg` 查詢，不自行建立索引。
2. 由 MissionId、main 的 lazy 分支及任務資料夾確認關卡集合，再逐關比對 scene、session、persistence、services、startup。
3. 核對 Schema literal、正式／開發 key、上一回合 key、withAutosave 間隔與回傳 loop、audio Layer release、四階段組裝及 module 載入數。
4. 對照共用 adapters／fixtures、runner 與手動頁選單；區分「程式已接入」「Node 已覆蓋」「瀏覽器實際執行」三種證據。

依變更範圍選擇紀錄位置：Effect 整合、E01～E09 契約、所有權／取消／錯誤／存檔／排程策略的變更或專項驗證，追加到 Effect 採用歷史；一般玩法、動畫、模型、提示與文案若沿用既有邊界，記在關卡設計文件或專項紀錄。純設計討論與一般文件維護不另追加 Effect 歷史。實際驗證摘要至少包含以下資訊：

```text
日期／變更主題：
程式基準 commit 與尚未提交的變更範圍：
關卡、配置、模式、建置與瀏覽器／裝置：
執行指令／故障案例及實際結果：
修正或發現的差異：
未執行項目、已知限制與後續補驗入口：
```

測試總數、bundle／precache 大小及歷次成功紀錄放在上述適用的執行紀錄段落，不回填到現行規則、README 或架構摘要。既有 Effect 歷史完整保留；後續一般關卡工作不再追加到該檔。
搬移既有紀錄時只調整相對連結；保留原日期、數字與範圍，不把原八關成果改寫成九關，也不以過去成功代替本次未執行的驗證。
