# Effect 採用與驗證歷史

本檔保存原分階段計畫及全部十二段實作／驗證紀錄，封存來源為 `8a74bce:docs/effect-usage.md`（2026-10-24）。
搬移只調整相對連結；原日期、任務範圍、測試數、bundle 數據、修正與未驗證限制完整保留。
當時的「目前」「本批」「其餘七關」只描述該次工作，不代表最新狀態；原八關結果不能推定為第九關已驗證。

現行規則見 [Effect 架構與維護指南](../effect-usage.md)，重跑方法與覆蓋範圍見 [驗證指南](../effect-verification.md)。
舊紀錄缺少個別驗證 commit 時，不以封存來源冒充當時執行版本；後續紀錄應附來源版本與工作目錄差異。
歷史資料不隨新關卡增加而改寫；需要更正時追加註記，新的結果另開日期段落。

## 分階段實作與驗收

| 階段 | 範圍／狀態 | 完成條件 |
| --- | --- | --- |
| 1 | E01、E02，八個任務已完成 | renderer 掛載後、connect 中途、最後存檔、audio close 失敗仍執行後續清理；錯誤分類；取消、切換與 HMR 不重複掛載。 |
| 2 | E03、E04，八個任務已完成 | rAF 拋錯能結束並清理任務；正常取消不顯示錯誤；音效同步拋錯／非同步拒絕仍可遊玩；解鎖在手勢內發生。 |
| 3 | E05、E06，八個任務已完成 | storage getter／get／set／remove 失敗、損壞 JSON、拒絕舊格式及矛盾狀態皆有測試；目前版本續玩、記憶體 fallback、刪除遮蔽與 pagehide 同步保存。 |
| 4 | E07、E08，八個任務已完成 | 可替換存檔／audio，正確 scope 與同步保存；啟動 spans 保留並行與正常取消語意，清理後關聯錯誤紀錄；比較 bundle 並保留懶載入。 |
| 5 | E09，八任務及全站導航／PWA 已完成 | 停止 rAF 仍可保存；隱藏跳過定期寫入；互相監督與中斷清理；保留各關 700／800 ms 間隔；快速導航／HMR 等待舊資源；PWA 1／2 秒 backoff、三次上限與取消。 |

### 2026-10-22 修路試點驗證（第一批）

第一批 `npm run check` 通過：**276 個測試（263 個 domain + 13 個生命週期／資源測試）**、TypeScript 檢查與正式建置。
新增測試使用 Node runner 與 DOM／renderer 替身，沒有另啟瀏覽器：

- [mission-lifecycle.test.ts](../../src/runtime/mission-lifecycle.test.ts)：模組／場景／session 錯誤分類與原始 cause、延遲載入中斷、初始化中斷、音效關閉拒絕後繼續清理、混合 Cause 診斷、多項資源與材質清理。
- [lifecycle.test.ts](../../src/missions/road-repair/lifecycle.test.ts)：真實 createScene 在 canvas 掛載後／observer 設定中途失敗，真實 connect 在監聽建立中途失敗，最後存檔拋錯仍取消 rAF／移除提示／解除監聽，以及存檔順序與 pointer capture 釋放。

互動驗證使用 **Codex 內建瀏覽器**、Vite 開發模式；已確認：

- 真實拖曳壓路機完成回程，整平趟數由 `1 / 2` 到 `2 / 2`，進度達 100%。
- 重載與 main.ts HMR 後，完成狀態及調整後的 `90 px` 參數保留。
- 修路 → 選關 → 蓋房子，以及連續上一頁／下一頁／上一頁切換正常。
- 選單 canvas 數為 0，任務與 HMR 後為 1；回選關再選修路從新回合開始，未出現 console error。

### 2026-10-22 E01、E02 推廣至其餘七個任務（第二批）

`npm run check` 通過：**307 個測試（263 個 domain + 44 個生命週期／資源測試）**、TypeScript 檢查與正式建置。
新增 [全任務 lifecycle.test.ts](../../src/missions/lifecycle.test.ts)，並將 DOM／renderer 替身集中在
[tests/helpers/lifecycle.ts](../../tests/helpers/lifecycle.ts)，由 Node runner 執行：

- 七個任務各驗證四條路徑：canvas 掛載後失敗且 renderer dispose 拋錯；observer 設定失敗且 geometry dispose 拋錯；connect 在監聽註冊中途失敗；取消時最後存檔與音效關閉同時失敗。
- 逐任務確認原始原因與任務 ID、事件取消、提示移除、rAF 取消、observer 斷開、canvas 移除，以及 session → audio → scene 的清理順序。
- 共用場景圖驗證 Mesh／Line／Points 資源去重與逐項釋放；救火另驗證停止水聲失敗仍清理，以及 noise.stop 與 AudioContext.close 同時失敗時保留兩個原因。
- 修路原有測試保留並改用共用測試替身；原有中斷／延遲載入／錯誤分類回歸通過。

Codex 內建瀏覽器在 Vite 開發模式逐關驗證，未啟動外部瀏覽器。每列皆完成進入任務、變更階段、重載、main.ts HMR、返回選單：

| 任務 | 重載／HMR 驗證階段與操作 | 結果 |
| --- | --- | --- |
| 蓋房子 | 水泥車 · 澆灌地基 | 階段保留 |
| 救火 | 消防車 · 幫忙滅火；真實按壓熄滅一個火點 | HMR 保留 `1 / 4` 火點進度 |
| 交通救援 | 拖吊車 · 接上掛鉤 | 階段保留 |
| 警察 | 重機 · 分路包抄 | 階段保留 |
| 碼頭 | 吊車 · 卸貨到岸上 | 階段保留，貨箱線框正常 |
| 山路 | 挖土機 · 搬走大石頭 | 階段保留 |
| 轉運站 | 公車 · 打開車門；真實拖曳開門、乘客下車 | HMR 保留後續「公車 · 離站」進度 |

每個任務重載／HMR 後 canvas 數為 1，返回選單為 0，console error 為空。
另確認修路重新進入正常，以及連續上一頁／下一頁／上一頁後仍只有一個任務 canvas，最後返回選單沒有殘留。
本次瀏覽器涵蓋生命週期與代表互動，沒有逐關完整通關或驗證所有配置。

### 2026-10-22 E03、E04 修路試點（第三批）

`npm run check` 通過：**321 個測試（263 個 domain + 58 個生命週期／資源測試）**、TypeScript 檢查與正式建置。
本批新增 14 個測試，既有修路清理測試配合 connect 回傳 runner 的契約更新：

- [frame-loop.test.ts](../../src/runtime/frame-loop.test.ts)：正常時間戳與單幀排程、取消與過期回呼、回呼拋錯、首次／後續排程失敗、取消 rAF 本身拋錯仍關閉外層 scope。
- [audio-unlock.test.ts](../../src/runtime/audio-unlock.test.ts)：同步啟動、pending 合併與後續重試、同步拋錯／非同步拒絕、開發診斷一次、正式模式安靜降級、診斷自身失敗，以及 unlock 內／等待中取消後的晚到拒絕。
- [修路 lifecycle.test.ts](../../src/missions/road-repair/lifecycle.test.ts)：真實 scene/session 的 renderer 與 HUD 更新失敗會回報原始原因並釋放事件、提示、音效、observer 和 renderer；真實音效按鈕遇到同步／非同步失敗仍保留 loop，離開後解除監聽。

互動驗證使用 **Codex 內建瀏覽器**與 Vite；新增獨立的
[手動故障測試頁](../../tests/manual/effect-runtime.html)，載入真實 `main.ts`，正式入口與建置不包含這些測試控制：

1. 執行 `npm run dev`，在內建瀏覽器開啟該伺服器的 `/tests/manual/effect-runtime.html`。測試頁預設修路並自動啟用開發模式；若已有開發快照，可用直達階段切到「壓路機 · 回程」。
2. 音效測試前重載，先按「下一次音效同步失敗」或「下一次音效非同步失敗」，再按遊戲音效鍵或拖曳車輛。測試頁會一次性替換 AudioContext constructor／resume，觸發後還原；每種情境重新載入後再測。
3. 「下一幀排程失敗」一次性令 rAF 排程拋錯；確認錯誤提示、canvas 移除，再返回選關並重新進入修路。

已驗證同步音效失敗與 Promise 拒絕各記錄一次 `AudioUnlockError` warning，兩種情境都能真實拖曳完成回程，整平趟數從 `1 / 2` 到 `2 / 2`、進度達 100%。
rAF 故障後記錄預期的 `Mission failed`，顯示執行失敗提示，canvas 數為 0；返回選關後可重新進入新回合，canvas 數為 1。
正常重載與 `main.ts` HMR 保留完成狀態與參數，canvas 仍為 1，沒有新增任務錯誤。
正常遊戲入口另確認 canvas 數為 1，console warning／error 為空；renderer／HUD 故障由上述 Node 整合測試覆蓋，瀏覽器故障注入針對排程與音效。
第三批僅完成修路試點；其餘七關的推廣與驗證記錄於下節。

### 2026-10-22 E03、E04 推廣至其餘七個任務（第四批）

全部八個 session 現在都回傳 frame-loop Effect，入口在 connect 初始化 wrapper 之外直接等待。
七個任務移除各自的 rAF 排程／取消 finalizer 與音效 unlock catch，改用同一組 runtime helper；
救火保留獨立的停止水聲 finalizer。逐幀計算、互動規則、快照格式與音符排程維持原行為。

`npm run check` 通過：**342 個測試（263 個 domain + 79 個生命週期／資源測試）**、TypeScript 檢查與正式建置。
[全任務 lifecycle.test.ts](../../src/missions/lifecycle.test.ts) 新增 21 個測試，七個任務各覆蓋：

- 真實 scene/session 的 renderer 拋錯，回報含正確任務 ID 與原始 cause 的 `FrameLoopError`；停止排程並清理音效、事件、提示、observer 與 renderer。
- 真實 HUD 更新拋錯，仍走同一清理與錯誤提示路徑；救火確認最後停止持續水聲。
- 真實音效按鈕的同步拋錯與非同步拒絕，後續 frame 仍正常渲染；正常取消不回報任務錯誤，取消後舊 frame 與事件皆不再執行。

既有七任務「最後存檔／音效 close 同時失敗」測試改為等待實際 runner，確認 frame 先停止且其餘 finalizer 照常執行。
共用 helper 的 pending 合併、晚到拒絕、診斷與排程失敗測試，以及修路試點測試全部保留。

[手動故障頁](../../tests/manual/effect-runtime.html) 已增加八關選單。切換測試任務會重載文件並重設故障控制；
各音效案例仍須先重載、設定故障，再按遊戲音效鍵或操作車輛。測試頁僅供 Vite 開發驗證，正式建置不包含它。
以下驗證全部使用 **Codex 內建瀏覽器**，每關皆完成音效同步失敗／Promise 拒絕、階段切換、重載、main.ts HMR、
rAF 排程失敗、返回選關與重新進入：

| 任務 | 重載／HMR 驗證階段 | 代表互動或觀察 |
| --- | --- | --- |
| 蓋房子 | 水泥車 · 澆灌地基 | 階段保留 |
| 救火 | 消防車 · 幫忙滅火 | 音效拒絕後真實按壓熄滅火點；重載／HMR 保留 `1 / 4` |
| 交通救援 | 拖吊車 · 接上掛鉤 | 階段保留 |
| 警察 | 重機 · 分路包抄 | 階段保留 |
| 碼頭 | 吊車 · 卸貨到岸上 | 階段保留 |
| 山路 | 挖土機 · 搬走大石頭 | 階段保留 |
| 轉運站 | 公車 · 離站 | 音效拒絕後拖開車門、乘客下車；重載／HMR 保留後續階段 |

七關故障後均顯示執行失敗提示，canvas 數為 0；返回選關仍為 0，重新進入與 HMR 後為 1。
整輪記錄符合注入次數：14 次音效 warning、7 次預期的 `Mission failed`、7 次 HMR 更新，沒有額外 warning／error。
另確認正常返回選關、修路重新進入與瀏覽器上一頁／下一頁切換沒有新增錯誤；正常轉運站入口的 canvas 為 1，console warning／error 為空。
瀏覽器覆蓋排程與音效故障；renderer／HUD 故障由 Node 整合測試覆蓋。本批沒有逐關完整通關或測試全部配置。

本次未執行 Playwright 瀏覽器套件或八任務完整通關／離線驗證。
既有 [development.spec.mjs](../../tests/e2e/development.spec.mjs) 與 [pwa.spec.mjs](../../tests/e2e/pwa.spec.mjs) 保留作 CI 回歸。
未來程式變更仍執行 `npm run check` 與受影響的回歸測試；互動驗證使用 Codex 內建瀏覽器。
音效手勢限制與真實觸控體驗仍以 iPad／手機測試為準。

### 2026-10-22 E05、E06 修路試點（第五批歷史紀錄）

此節記錄當時結果；舊版遷移政策與測試預期已由第六批取代，以下並非目前相容承諾。

`npm run check` 通過：**358 個測試（263 個 domain + 79 個生命週期／資源 + 16 個儲存／persistence 測試）**、TypeScript 檢查與正式建置。
新增測試皆由 Node runner 執行：

- [storage.test.ts](../../src/runtime/storage.test.ts)：getter／get／set／remove 拒絕、原始 cause、損壞 JSON、循環引用／BigInt／undefined 編碼失敗、正常同步存取、開發診斷去重與正式安靜降級。
- [progress.test.ts](../../src/app/progress.test.ts)：共用正式進度的記憶體複本、讀取損壞資料、儲存遭拒、刪除遮蔽、任務／徽章／靜音 key 隔離及偏好保留。
- [修路 persistence.test.ts](../../src/missions/road-repair/persistence.test.ts)：每個直達階段、有限值與型別、來源版本、矛盾貨物／車輛狀態、舊版遷移、開發 memory／HMR、正式與開發 key 分離、真實 connect 的兩種 pagehide 同步保存、上一回合記憶體優先。

新增獨立的 [儲存故障測試頁](../../tests/manual/effect-storage.html)，在 Vite 啟動後以 **Codex 內建瀏覽器**開啟
`/tests/manual/effect-storage.html`。頁面載入真實 main.ts；正式／開發模式、存檔案例與故障皆由可見控制選擇，
按「載入測試案例」建立新的隔離 run。所有遊戲 storage key 都映射至測試前綴，不覆寫一般遊戲的存檔／徽章／偏好。
「觸發 pagehide 並檢查存檔」在事件返回的同一個同步呼叫中讀回寫入次數與資料，無須注入瀏覽器腳本。

| 內建瀏覽器案例 | 實際結果 |
| --- | --- |
| 有效開發存檔 | 真實拖曳完成回程，`1 / 2` → `2 / 2`、100%；pagehide 同步寫入一次。重載與 main.ts HMR 保留進度及 `90 px` 參數。 |
| 有效正式存檔 | 完成回程、同步保存、重載接續，靜音保留；完成徽章出現在選單，再玩一次從新局開始且偏好保留。 |
| 損壞 JSON、錯誤數字型別、矛盾貨物 | 各有預期 SnapshotDecodeError 診斷，安全從挖土機新局開始，canvas 為 1，沒有任務錯誤畫面。 |
| 舊版搬運中 | 保留已送達 `[0]`、鏟斗載料 `1`，取消舊拖曳為 carrying；同步保存為 version 1，重載後仍保留載料。 |
| storage getter／讀取拒絕 | 正常開啟新局；getter 拒絕時切到壓路機回程後，main.ts HMR 仍保留記憶體中的階段。 |
| 寫入與刪除拒絕 | 返回選單後重新選關從 0 開始，即使持久存檔仍是舊壓路機回程；HMR 保留新局及靜音，不讀回舊局。 |

整輪只有注入故障對應的可選儲存 warning，沒有 console error 或額外 Mission failed；週期存檔沒有重複刷出相同診斷。
任務與 HMR 後 canvas 為 1，返回選單為 0。瀏覽器使用 Vite 開發建置，`dev=0` 驗證正式存檔路徑；正式建置靜默診斷由 Node 測試覆蓋。
本批沒有執行外部 Playwright 瀏覽器或其餘七關的完整通關；它們的既有 domain／生命週期回歸全部通過。

與第四批建置相比，precache 仍為 55 個項目，總量由 **1036.31 → 1086.46 KiB（+50.15 KiB）**。
修路 session lazy chunk 由 17.93 → 63.61 kB（gzip 6.75 → 21.74 kB），包含新的 Schema 驗證；入口仍以動態 import 載入它。
共用 Effect chunk 由 33.74 → 38.14 kB、入口 JS 由 34.01 → 35.19 kB，故不是零入口成本。
既有 Three.js／geometry 大型 chunk 警告仍存在；手動故障頁不包含在正式入口或建置中。

### 2026-10-22 E05、E06 八任務推廣與目前版本限定（第六批歷史紀錄）

`npm run check` 通過：**409 個測試（263 個 domain + 79 個生命週期／資源 + 67 個儲存／persistence）**、TypeScript 檢查與正式建置。
本批新增 51 個測試，原有舊版遷移測試改為拒絕舊格式，並保留目前版本部分進度的斷言，沒有停用測試。

- [七關 persistence 整合測試](../../src/missions/persistence.test.ts) 共 48 個：每關全部直達階段與配置、代表性部分工作、型別／數字／不變量、版本與逐一缺少根欄位、正式／開發舊檔開新局、pagehide 同步保存、儲存拒絕時的 memory fallback；六關另驗證上一回合寫入失敗後連續新局不受舊 storage 覆蓋。
- [snapshot.test.ts](../../src/runtime/snapshot.test.ts) 共 2 個：先檢查原始鍵、錯誤路徑、拒絕無效輸入、domain 拋錯與恢復後不合法資料的分類。
- [development.test.ts](../../src/app/development.test.ts) 共 1 個：複製快照、key 隔離、記憶體優先及 storage getter 拒絕。
- 第五批既有 16 個儲存／persistence 測試中的修路版本案例改成拒絕缺少 version、round、gate、hauler、control、cargo 等目前必要欄位；domain 測試同樣不再預期遷移。
- 既有 [traffic.spec.mjs](../../tests/e2e/traffic.spec.mjs) 改為舊檔開新局；[development.spec.mjs](../../tests/e2e/development.spec.mjs) 的拖吊動畫案例改用完整版本 3 fixture。兩檔語法檢查通過，該 fixture 亦直接通過 Schema／domain decoder；本批未執行外部瀏覽器套件。

[手動測試頁](../../tests/manual/effect-storage.html) 已擴為八任務，可選正式／開發存檔、有效部分進度、損壞 JSON、數字型別、矛盾狀態、舊版與 storage 故障。
它載入真實 main.ts，使用 [共用純 fixtures](../../tests/helpers/snapshots.ts)，所有 key 都映射到隔離 run；診斷面板記錄 warning 分類與 error 數。
救火、警察本來沒有歷史舊格式，舊版案例使用不支援的 version 0；其他有歷史格式的任務使用先前真實舊格式，修路使用缺少版本／配置的舊結構。

本批以 **Codex 內建瀏覽器** 操作可見測試控制與遊戲，驗證結果如下：

| 案例 | 覆蓋與結果 |
| --- | --- |
| 有效目前版本 | 七關各自正式／開發模式的 pagehide 都同步寫入一次；整頁重載後 #app 的進度資料完整一致、canvas 1、error 0。修路目前版本可正常載入。 |
| 部分工作 | 蓋房子澆灌 `[0.4,0,1]`；救火已滅一處；交通選車與拖吊車型；警察已完成 bike1；碼頭懸吊第 2 箱；山路已交付 0、挖斗載 2；轉運站公車門開 0.4。 |
| 舊版本／矛盾狀態／損壞 JSON／數字字串 | 八關各自正式路徑都開新局，分別有一次 schema／invariant／json／schema 診斷；canvas 1、error 0。開發舊檔路徑另由 Node 整合測試覆蓋。 |
| getter／get 拒絕 | 七關開發模式皆可開新局與同步嘗試保存；只有預期 StorageUnavailable、error 0。 |
| set 拒絕與 main.ts HMR | 七關先讀入部分進度，再用可見開發階段切到 complete；磁碟仍停在原部分進度。main.ts HMR 後仍為 complete，#app 資料一致、canvas 1、每個 key/op 診斷不重複、error 0。 |
| set／remove 拒絕與重選 | 七關正式模式由部分進度回選單再進入，磁碟仍是舊局但畫面為新局；靜音維持 true，選單 canvas 0、任務 canvas 1、error 0。轉運站再驗證 main.ts HMR 仍保留新局與靜音。 |
| 真實操作 | 轉運站從 0.4 開門進度用拖曳完成開門，進入自動下車，再保存與重載接續。 |

HMR 驗證期間的一次原始碼註解修改觸發測試頁整頁重載，因此該次警察結果不算 HMR 通過；停止原始碼修改後重新觸發 main.ts HMR 已通過。
記憶體只能保留同頁導航／main.ts HMR：storage 寫入拒絕時，整頁重載仍只能讀到先前磁碟資料。
本批沒有跑外部 Playwright、逐關完整通關、全部配置的瀏覽器流程或離線安裝；Node 覆蓋全部直達配置與既有規則。
Vite 的 dev=0 代表正式存檔路徑，正式建置安靜降級由 Node 測試覆蓋。

相較第五批，precache **55 → 56 項、1086.46 → 1087.65 KiB（+1.19 KiB）**；入口 JS **35.19 → 35.24 kB**，
共用 Effect chunk **38.14 → 38.20 kB**。新增 Schema 共用後分包重新分配，因此不以個別 session chunk 相加推論入口成本。
建置入口仍有 18 個動態 import；靜態依賴為共用 Effect 與兩個車輛圖案 chunk，任務模組保持懶載入。
既有 Three.js／geometry 大型 chunk 警告仍在；手動測試頁未進入正式建置。

### 2026-10-22 E07、E08 修路試點（第七批歷史紀錄）

`npm run check` 通過：**423 個測試**、TypeScript 檢查與正式建置；原有 409 個測試維持通過，本批新增 14 個。

- [修路 services.test.ts](../../src/missions/road-repair/services.test.ts) 共 10 個：可注入完全隔離的存檔／偏好與開發記憶體、HMR 優先與完整目前格式、正式／開發真實 session 的同步 pagehide、Layer 資源存活到 connection 結束、prepare／scene／audio／connect 故障的原始 cause 與清理、重複進入取得獨立音效、等待非同步 audio close 且拒絕後仍清理 scene。
- [mission-startup.test.ts](../../src/runtime/mission-startup.test.ts) 共 4 個：真正並行的三個載入、NativeSpan 父子關係／attributes／結束時機、取消後晚到的 Promise 不啟動 scene、原始載入 cause 與 logger annotations、scope 清理後只記一次失敗、混合 cleanup defect 與壞掉的摘要／logger。

新增 [effect-startup.html](../../tests/manual/effect-startup.html)，在 Vite 開啟 `/tests/manual/effect-startup.html` 即可用可見控制選擇正式／開發存檔、正常啟動、場景／控制器故障與 storage getter 拒絕。
它載入真實 main.ts，將 storage key 映射到隔離 run；顯示最近三次啟動的階段結果與時間，另可觸發 pagehide、rAF 故障。
此頁不包含在正式建置，不在產品流程加入診斷控制。

本批全部瀏覽器操作使用 **Codex 內建瀏覽器**：

| 案例 | 實際結果 |
| --- | --- |
| 正常啟動 | 根摘要與七個階段皆 success，canvas 1；啟動摘要不隨遊玩持續增加。 |
| 真實拖曳與重載 | 開發／正式存檔路徑皆從壓路機回程完成 `1 / 2 → 2 / 2`、100%；pagehide 同步寫入一次，完成後重載的 #app 資料一致。開發調校參數 90 px 保留。 |
| main.ts HMR | 完成進度與單一 canvas 保留，startupId 遞增、每次多一份成功摘要，沒有 Mission failed 或未處理錯誤。 |
| 返回選關／重進入 | 選單 canvas 0、再進入 canvas 1 且為新局；靜音保留。正式完成徽章顯示，切到蓋房子也保留靜音且未增加修路啟動紀錄。 |
| 場景初始化失敗 | `scene` failure；一筆帶 SceneInitError／原始錯誤與 span 路徑的 Mission failed；canvas 0，可回選關重試成功。 |
| 控制器連接失敗 | audio 已取得、`connect` failure；一筆 SessionInitError，canvas 0，可回選關重試成功。沒有未處理拒絕。 |
| 啟動後 rAF 失敗 | 已成功的啟動摘要維持 success，不新增啟動；另記一次 FrameLoopError 並清理為 canvas 0，顯示既有執行期錯誤提示。 |
| storage getter 拒絕 | 啟動成功，僅預期去重 warning；改到 complete 後磁碟仍為回程一趟，HMR 保留記憶體的兩趟完成狀態與 canvas 1。 |
| 正式建置預覽 | 正式 dist 在本機 preview 啟動修路，canvas 1、無開發面板、無 Mission startup 摘要、無 console warning/error。 |

修路故障紀錄經 Effect 預設 logger 輸出 ERROR 等級（瀏覽器 console 方法是 log）；驗證依訊息與 Cause 判斷，不以 console.error 次數代替失敗數。
啟動取消與模組拒絕／晚到由 Node 測試覆蓋；本批沒有逐關完整通關、執行外部 Playwright 或驗證離線安裝。
保留原本 E05／E06 的限制：持久寫入被拒時，記憶體只能支援同頁導航與 main.ts HMR，無法保證整頁重載續玩。
第七批當時尚未推廣其他七關；後續推廣與驗證見第八批。全專案既有 409 個測試與蓋房子切換 smoke check 在當批維持通過。

與第六批相比，precache **56 → 55 項、1087.65 → 1104.93 KiB（+17.28 KiB）**。
入口 JS **35.24 → 36.23 kB**，共用 Effect chunk **38.20 → 58.26 kB**；新 progress chunk 2.98 kB，修路 startup lazy chunk 20.02 kB。
Layer 與 tracing 改變共用 chunk 分配，**不是零入口成本**；入口仍有 18 個動態 import，靜態依賴為 progress 與 Effect，修路場景／控制器／音效保留 lazy 路徑。
既有 Three.js／geometry 大型 chunk 警告仍存在。這批建立可替換邊界與可觀測性，不宣稱載入加速。

### 2026-10-22 E07、E08 推廣其餘七關（第八批歷史紀錄）

`npm run check` 通過：**479 個測試**、TypeScript 檢查與正式建置。新增 [services.test.ts](../../src/missions/services.test.ts) **56 個測試**（每關八個），原有 423 個保留。
測試涵蓋隔離的快照／偏好／開發記憶體、目前格式與舊版拒絕、刪除遮蔽、正式與開發真實 session 的同步 pagehide、儲存拒絕後續玩、prepare／scene／audio／connect 原始 cause 與回收、重進入的獨立音效，以及等待非同步關閉後才釋放場景。救火另外確認保存 → 停止水聲 → audio → scene 的順序。
既有 tracing 測試持續涵蓋並行載入、父子 spans、取消／晚到 Promise、清理後 annotations 與診斷 sink 失敗。

[effect-startup.html](../../tests/manual/effect-startup.html) 已擴為八關；七關與 Node 共用 [snapshotFixtures](../../tests/helpers/snapshots.ts)。所有瀏覽器操作使用 **Codex 內建瀏覽器**，測試入口的 storage keys 保持隔離。

| 案例 | 實際結果 |
| --- | --- |
| 七關 × 正式／開發續玩 | 共 14 組：部分工作與配置重載保留，失效 dragging 正常取消；pagehide 同步寫入一次，canvas 1，零 warning／Mission failed／未處理錯誤。比較快照工作欄位，排除正常流逝的 elapsed。 |
| 保留的部分工作 | 房屋 pours `[0.4,0,1]`；消防一火點已熄；交通第一台拖車選擇與 x=-9；警察 bike1 到位；碼頭貨箱 1 已吊起；山路 delivered `[0]`／carried 2；轉運站公車門 0.4。 |
| 分段追蹤 | 救火七階段、其餘六關六階段，每次啟動一份 success。原修路七階段另 smoke check 通過。 |
| 七關 × scene／connect 故障 | 共 14 組：對應階段 failure、一次 Mission failed、canvas 0，沒有未處理錯誤。轉運站由錯誤頁回選關重試成功，startupId 遞增。 |
| 七關啟動後 rAF 故障 | 各記一次執行期錯誤並清理 canvas；原 startup 摘要仍為 success，沒有多記一次啟動。 |
| 七關 storage getter 拒絕與 HMR | 透過開發選單設為 complete、切換靜音；pagehide 磁碟零寫入且仍是舊部分快照。main.ts HMR 後完成進度／靜音保留、canvas 1、startupId 遞增；僅預期去重 storage warnings，零 Mission failed／未處理錯誤。 |
| 正式建置 preview | 七關逐一選入／回選關；canvas 1 → 0、共享靜音保留、沒有開發面板、沒有 Mission startup／Mission failed 或 console warning/error。 |

與第七批相比，precache 維持 **55 項，1104.93 → 1109.52 KiB（+4.59 KiB）**。
入口 JS 94.44 kB（gzip 32.50 kB）：bundler 已把先前分開的 Effect 程式合併進入口，不能直接用舊入口 36.23 kB 當作總量比較。
共用 mission-persistence lazy chunk 為 1.39 kB；八關 startup 與 scene 仍走 lazy 路徑，入口維持 18 個動態 import，靜態依賴為兩個小型車輛插圖模組。
既有 578.24 kB geometry chunk 警告仍存在，本批不宣稱啟動加速。

驗證範圍是服務生命週期、續玩、診斷與切換，沒有重跑七關完整手勢通關、外部 Playwright 或離線安裝。
HMR 的完成狀態由開發控制選擇，非手勢通關。storage 被拒時，同頁記憶體仍不能保證整頁重載續玩；此限制不變。

### 2026-10-22 E09 修路試點與全站共用部分（第九批歷史紀錄）

`npm run check` 通過：**499 個測試**、TypeScript 檢查與正式建置。新增 20 個測試：

- [runtime/autosave.test.ts](../../src/runtime/autosave.test.ts) 五個：799／800 ms 邊界、無動畫仍保存、隱藏跳過、無追補突發、取消、worker／frame 互相監督、原始 cause、重進入與 cleanup defect。
- [修路 autosave.test.ts](../../src/missions/road-repair/autosave.test.ts) 兩個：正式／開發真實 session，隔離存檔服務，最新狀態、同步 pagehide／visibilitychange、寫入拒絕後記憶體優先，以及保存 → audio → scene 清理。
- [navigation.test.ts](../../src/app/navigation.test.ts) 五個：快速連續導航保留最早的清理等待、HMR 交接、晚到模組忽略、混合 cleanup defect 診斷順序、選單 disposer 一次。
- [pwa.test.ts](../../src/app/pwa.test.ts) 八個：1／2 秒 backoff 與三次上限、成功恢復、SecurityError／SyntaxError 不重試、等待 load／backoff 時取消、晚到拒絕與診斷拋錯。

瀏覽器操作全部使用 **Codex 內建瀏覽器**。[effect-autosave.html](../../tests/manual/effect-autosave.html) 匯入真實 main，存檔 key 以 run 隔離；[effect-pwa.html](../../tests/manual/effect-pwa.html) 呼叫真實註冊控制器，register 使用可控替身，不註冊測試 Service Worker。

| 案例 | 實際結果 |
| --- | --- |
| 修路正式／開發：凍結 rAF | 2.6 秒內仍有 3～4 次存檔，動畫回呼為 0，canvas 1；寫入時間約隔 800 ms。首次 800 ms 的精確邊界由 TestClock 驗證。 |
| 模擬 document.hidden | visibilitychange 先同步保存；接著 2.6 秒定期寫入為 0，pagehide 仍同步寫入 1 次；恢復可見後按間隔寫入，沒有追補。這是測試控制項模擬隱藏狀態，不宣稱測過所有作業系統背景節流。 |
| 拒絕寫入與開發 HMR | 開發控制切到 complete／兩趟；磁碟仍是原本 roller／一趟，同頁與 HMR 保留最新記憶體。恢復寫入、pagehide、重載後保留完成；僅預期去重 warning，無任務失敗。 |
| 快速切關與非同步音效關閉 | 將真實 audio close 後續等待延長 600 ms，連續切房屋／消防／修路；只有最新修路啟動，舊音效關閉一次，觀察到的最大 canvas 為 1，無錯誤。精確清理順序另由 Node gates 驗證。 |
| 正式 HMR／重載 | 部分整平一趟／88% 與靜音保留，HMR 等待 audio close；startupId 遞增，2.6 秒 3 次存檔、canvas 1，沒有重複 worker 或錯誤。 |
| worker／frame 故障 | 快照複製與 rAF 排程各注入一次拋錯：對應存檔／執行錯誤提示、每次一筆 Mission failed、canvas 0；清理後 2.6 秒存檔／動畫／待執行幀均 0，無未處理錯誤。startup 仍為 success，錯誤頁可回選關再進入。 |
| 選單清理 | 離開修路後 2.6 秒存檔／動畫／待執行幀均 0，canvas 0。 |
| PWA 重試 | 約 0／1005／3009 ms 嘗試，第三次成功；持續失敗也只嘗試三次並警告一次。SecurityError 僅一次嘗試；backoff 取消後沒有第二次，load 前取消後零嘗試，晚到 Promise 拒絕無警告或未處理拒絕。 |
| 正式建置八關導航 | 八關逐一進入／回選關，canvas 1 → 0、無開發 UI、無 Mission startup／Mission failed／console warning 或 error；瀏覽器上一頁恢復轉運站、下一頁回選單也正常。 |

與第八批相比，precache 維持 **55 項，1109.52 → 1114.62 KiB（+5.10 KiB）**；入口 **94.44 → 99.65 kB**，gzip **32.50 → 34.41 kB**。修路 startup 20.01 kB、共用 mission-persistence 1.39 kB。保留 18 個動態 import 與各關 scene／startup 懶載入；既有 geometry 578.24 kB 大 chunk 警告仍存在。此批為生命週期與排程改造，不宣稱載入加速。

本批沒有把其餘七關的定期存檔改成 Schedule，也未重跑八關完整手勢通關、真實斷網／離線安裝或 BFCache 往返。PWA 的故障與時間驗證使用上述替身；正式 preview 僅確認遊戲與導航沒有回歸。存檔拒絕時，未寫入的記憶體進度仍可能在整頁重載後遺失。

### 2026-10-22 E09 自動存檔推廣其餘七關（第十批歷史紀錄）

`npm run check` 通過：**527 個測試**、TypeScript 檢查與正式建置。[services.test.ts](../../src/missions/services.test.ts) 新增 **28 個測試**（七關各四個），原有 499 個保留；[lifecycle.test.ts](../../src/missions/lifecycle.test.ts) 的 loop 契約同步加入 `AutosaveError`。

逐關以真實 startup／session 與隔離存檔服務驗證：正式／開發各一組 TestClock 測試，確認第一個 699／799 ms 不寫入、700／800 ms 才保存、沒有 rAF 回呼仍保存最新 session 狀態；隱藏跳過定期寫入、visibilitychange／pagehide 同步寫入、恢復可見不追補、寫入拒絕後新記憶體優先。每關另有 autosave／frame 兩種失敗案例，保留 mission 與原始 cause，停止兩個工作，再依序保存、關閉音效與釋放場景；消防另確認最後保存後停止水聲。取消／失敗後推進十個間隔，皆沒有殘留保存。

[effect-autosave.html](../../tests/manual/effect-autosave.html) 擴為八關，沿用 [snapshotFixtures](../../tests/helpers/snapshots.ts) 的部分進度，並以 run 分隔所有測試存檔。所有瀏覽器操作使用 **Codex 內建瀏覽器**。

| 案例 | 實際結果 |
| --- | --- |
| 七關 × 正式／開發，動畫凍結 | 14 組皆在 2.6 秒內保存 3～4 次、動畫回呼 0、canvas 1。房屋／消防／交通沿用 800 ms，警察／碼頭／山路／轉運站沿用 700 ms；精確首次邊界另由 TestClock 驗證。 |
| 七關正式存檔與重載 | pagehide 同步寫入一次；重載保留 concrete、ground-fire、tow-exit、bikes、unload、excavate、bus-door 等部分快照，零 warning／Mission failed／未處理錯誤。 |
| 七關模擬隱藏與離場 | visibilitychange 同步保存一次，之後 2.6 秒定期寫入 0；隱藏時 pagehide 仍寫入一次。回選單後觀察 2.6 秒，存檔／動畫／待執行幀均 0、canvas 0。 |
| 七關 × 存檔／動畫故障 | 共 14 組：快照複製拋錯顯示進度無法保存，rAF 排程拋錯顯示執行失敗；每次一筆 Mission failed、canvas 0，接著 2.6 秒存檔／動畫／待執行幀均 0，沒有未處理錯誤。 |
| 消防／碼頭寫入拒絕與 HMR | 代表 800／700 ms 兩種間隔。用開發選單切到 complete，磁碟仍停在舊部分快照；HMR 等待延長 600 ms 的真實 audio close，完成狀態與靜音保留，canvas 1、audio 關閉一次。2.6 秒僅 3／4 次寫入嘗試，沒有重複 worker；各一個去重 storage warning，零任務失敗。恢復寫入、pagehide、重載後仍為 complete。 |
| 新版正式 preview | 先確認入口資產為本次 `index-K5vjTO_2.js`；舊 Service Worker 控制的分頁關閉後，新分頁載入新版。八關逐一選入／返回，canvas 1 → 0，沒有開發 UI、Mission startup／Mission failed 或 console warning/error。 |

與第九批相比，precache 維持 **55 項，1114.62 → 1114.70 KiB（+0.08 KiB）**；入口仍為 **99.65 kB**，gzip **34.41 → 34.42 kB**，共用 mission-persistence 1.39 kB。18 個動態 import 與各關 scene／startup 懶載入保留；geometry 578.24 kB 的既有大 chunk 警告不變。直接匯入 Effect 的正式檔案仍是 52 個。

驗證集中於保存、失敗監督與資源生命週期，沒有重跑七關完整手勢通關。隱藏狀態由測試控制項模擬，未涵蓋所有背景節流策略；瀏覽器 HMR 本批抽驗消防與碼頭，其餘關的取消／失敗清理由逐關 Node 與上述瀏覽器案例覆蓋。導航與 PWA 實作未變，相關測試納入完整回歸，本批未重做 PWA 故障替身、離線安裝或 BFCache 驗證。寫入拒絕時，尚未持久化的記憶體仍可能在整頁重載後遺失。

### 2026-10-22 E01～E09 八關全面檢查（第十一批，原八關稽核）

檢查全部八關的 scene／session／persistence／services／startup、修路 devtools，以及共用 storage、frame loop、audio unlock、startup diagnostics、autosave、navigation 與 PWA。正式程式直接匯入 Effect 的檔案維持 52 個，未發現漏接某一關的 E01～E09 路徑；故障注入找到並修正以下四項邊界問題。

| 項目 | 重現問題與修正 |
| --- | --- |
| E01／E04 消防水聲 | context 建立後，若水聲節點初始化失敗，後續 unlock 原本只檢查 context，無法重新建立水聲。現在回滾部分 source／filter／gain，下一次手勢重新建圖，完成後不重複建立；離場明確釋放 filter。 |
| E02／E08 音效關閉診斷 | audio.dispose 拒絕且 console.error 同時拋錯時，原本把正常取消變成 defect。現在隔離診斷失敗，仍嘗試回報含原始 cause 的 AudioCloseError，並繼續場景清理。 |
| E05 注入的 storage reporter | 預設 reporter 原已隔離 logger，但直接注入會拋錯的 reporter 仍可破壞同步降級。現在 boundary 本身也隔離 reporter；讀、寫、刪除及 JSON 失敗維持既定 fallback。 |
| E08 啟動計時 | 注入的 now 在開始／階段結束拋錯，原本可能阻止啟動或替換原始 Exit；非有限值也會產生 NaN 時間。現在隔離計時錯誤，無法取得有效時間時以 0 表示，保留階段結果、原始失敗及取消語意。 |

這些是測試注入所重現的邊界問題，不代表一般瀏覽器的 performance.now 或 console 已發生故障。計時與診斷降級只處理觀測功能，不吞掉遊戲、存檔複製或資源本身的非預期缺陷。

| 檢查範圍 | 八關一致性結論 |
| --- | --- |
| E01 資源所有權 | 八個 scene 都登記 renderer、scene graph、陰影、材質快取及 observer；八個 connection 都獨立登記輸入、提示、拖曳取消與最後存檔。救火多一個停止水聲 finalizer，屬必要差異。 |
| E02 錯誤分類 | 八關都使用共用 module／scene／session／audio close 邊界；純取消安靜，真正失敗在清理後記錄，舊導航不覆蓋新畫面。 |
| E03 動畫監督 | 八關都回傳等待中的共用 frame-loop Effect，排程、render 與 HUD 失敗都能終止任務並清理。 |
| E04 手勢音效 | 八關都使用同步開始、合併 pending、觀察拒絕與 signal 取消的 unlocker；消防額外補齊水聲部分初始化後的重試。 |
| E05／E06 存檔 | 八關正式／開發路徑都有同步 storage 降級及目前版本 Schema；保留記憶體優先、部分工作及取消失效輸入。消防沒有上一回合配置；修路有自己的 envelope、調校與 HMR 優先序。 |
| E07 服務 | 八關都從各自 Context／Layer 取得 persistence 與 scoped audio，場景先取得、connection 先釋放；沒有額外內層 scope 提早關閉音效。 |
| E08 追蹤 | 八關都有根 span 與 prepare／scene／audio／connect；修路／救火三個模組載入共七階段，其他六關兩個載入共六階段。診斷不延伸到每一幀。 |
| E09 排程與全站 | 八關都以 withAutosave 共同監督 loop，hidden 跳過定期寫入，pagehide／最後存檔仍同步。共用導航保留清理等待，PWA 有界重試與取消維持原契約。 |

保留的任務差異如下；版本與間隔不同是既有設計，沒有為了統一表面數字而改動。

| 任務 | 當前存檔版本 | 定期存檔 | 啟動階段 |
| --- | --- | --- | --- |
| 修路 | 1 | 800 ms | 7 |
| 蓋房子 | 6 | 800 ms | 6 |
| 救火 | 1 | 800 ms | 7 |
| 交通救援 | 3 | 800 ms | 6 |
| 警察 | 1 | 700 ms | 6 |
| 碼頭 | 3 | 700 ms | 6 |
| 山路 | 3 | 700 ms | 6 |
| 轉運站 | 4 | 700 ms | 6 |

`npm run check` 通過：**535 個測試**、TypeScript 檢查與正式建置。新增八個測試先確認原實作失敗，再驗證修正：消防 gain／start 部分失敗兩例、音效清理 logger 一例、注入 storage reporter 一例、throw／階段結束 throw／NaN／Infinity 計時四例；計時案例各涵蓋成功、失敗及取消。既有逐關資源清理、正式／開發服務、Schema、TestClock、navigation 與 PWA 測試全部通過。

另做一次 domain → JSON → decoder 稽核：各關預設配置的每個入口階段以 0.1 秒推進，最多 150 步或到狀態不變，合計 **5,234 個快照**（修路 652、房屋 1,153、消防 1,684、交通 338、警察 189、碼頭 246、山路 465、轉運 507）皆能解碼。這是自動演進取樣，不等同窮舉所有手勢組合。

所有瀏覽器操作使用 **Codex 內建瀏覽器**；[effect-runtime.html](../../tests/manual/effect-runtime.html) 新增水聲節點及音效關閉／logger 雙故障控制與計數，沿用 [effect-autosave.html](../../tests/manual/effect-autosave.html) 的隔離存檔案例。

| 瀏覽器案例 | 本批實際結果 |
| --- | --- |
| 消防部分初始化與重試 | 第一次 createGain 故障：context 1、水聲啟動 0、filter 釋放 1、解鎖警告 1，遊戲繼續。第二次手勢：context 仍 1、水聲啟動 1；離場後 filter 累計釋放 2、context 關閉 1。 |
| 八關音效關閉／logger 雙故障 | 使用真實 AudioContext，close 完成後注入拒絕，再讓關閉診斷拋錯。八關皆正常返回選單、canvas 0、context 關閉 1、關閉診斷嘗試 1，Mission failed／未處理錯誤皆 0。真正 close 拒絕且未完成的情況由 Node 測試覆蓋。 |
| 八關正式存檔與動畫凍結 | 前四關在 2.6 秒內寫入 3 次、後四關 4 次，動畫回呼皆 0；每關 pagehide 同步寫入 1 次。精確 700／800 ms 邊界由 TestClock 驗證。 |
| 八關離場停止 | 每關回選單後再觀察 2.6 秒，存檔嘗試／成功、動畫回呼與待執行幀皆 0；沒有 warning、Mission failed 或未處理錯誤。 |
| 新版正式建置 | 關閉舊 Service Worker 控制的分頁，再核對入口為本批 index-DdA-rzFX.js。八關逐一選入、操作音效、返回，canvas 1 → 0，無開發 UI 或 console warning/error。 |

與第十批相比，precache 維持 **55 項，1114.70 → 1115.05 KiB（+0.35 KiB）**；入口 **99.65 → 99.80 kB**、gzip **34.42 → 34.45 kB**。保留 18 個動態 import、各關 lazy 邊界及原有 geometry 578.24 kB 大 chunk 警告。

本批未重跑八關完整手勢通關、HMR、PWA 瀏覽器故障替身、離線安裝或 BFCache；相關未修改邊界由既有測試及前批紀錄補充。本次瀏覽器排程測試使用正式存檔模式，開發模式由完整逐關 Node 回歸覆蓋。儲存拒絕後的記憶體無法跨整頁重載保證續玩、原生 import／resume／register 無法被 Effect 實際取消，以及 DOM／ResizeObserver 回呼不屬於 frame-loop 邊界等限制仍然保留。

### 2026-10-24 第九關沿用 E01～E09

新增 `sanitation/scene.ts`、`session.ts`、`persistence.ts`、`services.ts`、`startup.ts` 五個 Effect 使用檔案；
其餘車輛、場地幾何、輸入規則與逐幀計算維持普通 TypeScript。新關使用既有 scene／renderer 所有權、
分類啟動錯誤、可選音效解鎖、Schema／同步儲存邊界、注入 persistence／scoped audio、六階段 startup span，
以及 700 ms 的共用 autosave 與 frame-loop 互相監督。全站導航與 PWA 策略沿用，新增 lazy 關卡入口。

清潔隊版本 2 保留抽選的回收組合與接棒次序、部分行車、兩種升桶高度、兩組裝載順序、物品位置、空桶、單向清掃成果與倒料時鐘；
重載／HMR 清掉舊手指與未提交停留，已完成不重播離場。只接受完整目前格式，不增加遷移分支。

新增 113 個清潔隊檢查及 26 個正式／開發共用整合回歸，`npm run check` 合計 **674 個測試**與正式建置通過。
共用回歸涵蓋部分初始化與清理失敗、frame／HUD 故障、音效解鎖、Schema／不變量、同步離頁保存、服務注入、
音效清理順序、啟動失敗及 TestClock 存檔排程。14 個正式 Playwright 案例通過：兩配置的桌面／直向手機模擬觸控全程、部分升桶與倒料重載、徽章／重玩與九關離線載入；另 2 個開發案例通過兩種升桶、六組回收物、HMR／配置重設及收刷後匯出的整車淨空。
Codex 內建瀏覽器亦對照原清掃車外觀、新車尾／側邊桶架與實際向上拖曳；未宣稱實體 iPad／Android 或可聽音訊已驗證。

### 2026-10-24 文件分拆與九關現況核對

程式基準為 `8a74bce`；本次尚未提交的變更僅涉及八份文件，沒有修改遊戲、測試或依賴。
將原 Effect 文件拆為現行架構／維護指南、驗證指南及本歷史檔。原分階段計畫與十二段實作／驗證紀錄逐段完整保留，
以搬移前內容比對確認僅調整相對連結；未把原八關成果改寫成九關，也未補造舊批次的執行版本。

核對九關的 scene、session、persistence、services、startup、main 載入分支與共用 helper，
確認皆接入 E01～E09；以來源交叉檢查目前 Schema 版本、存檔間隔、六／七啟動階段、開發 key 與必要例外。
現行指南補齊清潔隊版本 2、700 ms 排程、六階段啟動、開發前綴與上一回合 key v2，
修正「修路以外七關」「消防以外七關」等已過時計數，並移除其他文件中重複的 Effect 實作批次與測試總數。

覆蓋核對發現：共用 Node adapters／fixtures 已包含九關，但 runtime／storage／startup／autosave 四個手動故障頁的選單仍只含原八關。
驗證指南明列此差異與補入口要求，沒有聲稱清潔隊已跑過這四頁；本次也未擴充手動頁。
根目錄新增 AGENTS.md，保留 CodeGraph 指引，要求維護既有關卡與新關卡設計先讀設計原則、Effect 契約及驗證指南。
README、architecture、PROJECT_PLAN 與 mission-design 同步導讀，提案及完成清單包含資源／取消／保存、測試登記與文件更新。

本次實際執行 `npm test`：**674 通過、0 失敗、0 跳過**。
八份文件的 189 個本機連結、37 個章節連結、歷史完整性與空白格式檢查通過；九關差異表與來源交叉核對通過。
本次是文件整理，未重跑正式建置、Playwright、Codex 內建瀏覽器或實體裝置；上列既有瀏覽器結果仍只代表各自記錄的版本與範圍。

### 2026-10-24 清潔隊手動故障頁補齊

程式基準 `8a74bce`；工作目錄保留前一批文件整理，本批新增四個 `tests/manual/effect-*.html` 選單入口、
startup／autosave 的九關標題，以及共用快照 fixture 的清潔隊版本 1 拒絕案例。遊戲與 runtime 實作、依賴均未變更。
前一筆「四頁尚未包含清潔隊」是當時狀態，完整保留；本批補齊後九關皆有 Node 與四個手動故障頁入口。

瀏覽器使用 **Codex 內建瀏覽器**，來源為本機 Vite `http://127.0.0.1:5174`，滑鼠操作、556 × 774 視窗。
runtime 頁依既有設計使用 `dev=1`；storage／startup／autosave 均分別驗證 `dev=1` 開發模式與 `dev=0` 正式存檔模式。
`dev=0` 仍是開發服務，不以此宣稱正式 bundle 已完成互動驗證。

| 頁面 | 實際執行案例 | 結果 |
| --- | --- | --- |
| runtime | 同步建構失敗、非同步 resume 拒絕、下一手勢重試、audio close 與診斷同時失敗、rAF 排程失敗及回選單。 | 解鎖失敗各一次 warning 且仍可玩；重試沿用／建立正常 context。close 與 logger 故障仍關閉 context、canvas 歸零，沒有任務失敗；frame 故障清理後只回報一次並顯示返回選單入口。 |
| storage | 兩模式各驗有效部分進度、版本 1、壞 JSON、錯誤數字型別、矛盾完成狀態；getter／get／set／remove／readonly；pagehide、重載、回選單重開及同頁重訪。 | 有效進度保留 bin-lift／版本 2；四種無效輸入分別回報 schema／json／invariant 並開新局。可用時 pagehide 同步寫入一次，getter 拒絕時無底層寫入；寫入失敗仍可玩。刪除拒絕確實觸發 remove 診斷，唯讀磁碟仍是舊 bin-lift 時畫面與同頁重訪仍使用新局記憶體。 |
| startup | 兩模式各驗正常六階段、scene／connect 故障、storage getter 降級，以及啟動成功後的 frame 故障。 | 正常只一筆 success；恢復 travel 0.4、aim 0.4、held null、action ready。scene／connect 分別回報 SceneInitError／SessionInitError、保留注入 cause，清理後零 canvas；storage 故障仍 success。執行期失敗保留已成功的 startup 摘要並只回報一次任務失敗。 |
| autosave | 兩模式各驗凍結 rAF、hidden／pagehide、拒絕寫入、延遲 close 後快速切關、回選單、clone／frame 故障。另實際拖曳開發模式升桶並重載。 | 凍結後 2.6 秒樣本皆寫入四次、動畫零次；hidden 樣本零次定期寫入，隱藏事件及 pagehide 各同步保存一次。拒寫時嘗試仍增加但成功零次且只可選警告。快速導航等待舊音效後才出現第二筆本關 success，最大畫布一個；離場及任一 worker 故障後樣本的嘗試／寫入／動畫／待執行皆為零。 |

clone 故障在動畫凍結時觸發，確認由存檔 worker 回報 AutosaveError；frame 故障為 FrameLoopError。
兩種故障皆只一次 Mission failed、零 canvas，沒有未處理拒絕。其他故障案例亦未出現未處理錯誤。
實際升桶由 travel 0.4 拖至約 0.8118；同步保存後重載保留高度、held 為 null，快速切關再回本關仍保留進度。
真實 timer 的四次寫入是本次樣本結果，不改變「700 ms 首次等待、完成後再等待且不追補」的排程契約。

`npm run check` 通過：**674 個 Node 測試、0 失敗、0 跳過**，TypeScript 與 Vite 正式建置成功。
precache **58 項／1159.33 KiB**；原有 geometry **578.24 kB** 大 chunk 警告仍在。四頁內嵌模組語法、九關選單與 fixture 對照檢查通過；190 個本機連結、38 個章節連結及原十二段歷史完整性檢查通過。
現行指南、驗證指南、README 與 PROJECT_PLAN 同步更新入口覆蓋；驗證指南補充「刪除故障需實際重開」與「快速導航等待新 success」操作條件。

本批未重跑原八關全部故障矩陣、完整手勢通關、HMR、正式 preview 互動、PWA 故障／離線安裝、Playwright 或實體裝置；
消防專屬水聲節點案例不適用清潔隊。可聽音訊、實際觸控與硬體效能仍未驗證，記憶體 fallback 也不保證儲存拒絕後跨整頁重載續玩。

### 2026-10-25 九關取景檢視與設計守則

程式基準 `8a74bce`；開始時工作目錄已有前述文件整理、四個手動故障頁及共用 fixture 的未提交變更，本次保留。
本批僅修改 AGENTS、PROJECT_PLAN、mission-design、effect-verification，新增 [九關取景檢視](../mission-framing-audit.md)，並追加本段歷史；沒有修改遊戲程式、測試、依賴或部署。
無 E01～E09 生命週期、資源所有權、取消、Schema 或排程變更；核對現行九關任務差異表及驗證入口後保持原登記。

讀取對話「規劃第九關垃圾清運」的左側裁減紀錄，並以 `git show 8a74bce` 核對最小投影高度／寬度由 18／23 改為 14.5／18.5，以及固定向右偏移 0.4。
約 24% 放大屬於該次已完成的變更，本批未重複計為新成果。
本次核對九關選單、lazy 入口、相機、主要作業範圍與動線，逐關列出上／下／左／右裁切候選及必留條件。
設計守則新增四邊取捨表、主體大小、全階段與配置範圍、手動／自動進出場、桌面與手機限制軸及取景驗收，並納入新關提案與既有關卡維護入口。

瀏覽器為 Codex 內建瀏覽器、本機 Vite `http://127.0.0.1:5174`、`dev=1`；九關均觀察桌面及直向代表階段。
主要 canvas 尺寸為 1280 × 800 與 390 × 844；開發面板另佔右側 300 px 或底部 225 px。
具體階段、配置及未覆蓋項目見[實際觀察表](../mission-framing-audit.md#首次審視的實際觀察與限制)。
發現手機九關均受最小寬度限制，僅裁上下不會放大車輛；山路 `sweep/layout=0` 的清掃車在起點已有左端出框，列為後續動線與取景一起檢查的既有限制。
優先候選為交通救援兩端行程、警察及山路的桌面留白；本批沒有實作裁切或宣稱新取景已通過互動驗證。

文件來源、相對連結、章節錨點與空白格式檢查通過；比對本回合開始前的歷史全文，確認僅在末尾追加，既有日期、數字與結果完整保留。
依純文件變更範圍，未重跑 Node 測試、建置或 Playwright；本次瀏覽器為代表畫面審視，未重跑完整手勢、所有配置／順序、取消／reload／HMR、正式 preview、PWA、橫向手機／平板或實體裝置。

### 2026-10-25 八關固定取景實作與驗證

基準 `8a74bce`。除使用者指定另行重新設計的警察隊外，八關調整固定取景、必要的手動車程與地面覆蓋。
E01～E09、生命週期與目前存檔格式無變更；消防與交通使用顯示／輸入映射保存原有絕對進度。
`npm run check`：682 個測試、TypeScript 與正式建置通過。內建瀏覽器檢查八關代表姿態、部分進度重載及受影響交接。
Playwright 因缺少 Chromium 未成功執行，不計為通過；未完整重玩所有關卡／配置，也未重跑正式 preview、PWA 或手動故障全套。
逐關範圍、四種畫布投影、限制與提交版本見[專項執行紀錄](mission-framing-20261025.md)，取景決策見[九關檢視](../mission-framing-audit.md)。

### 2026-10-28 警察臨檢改版提案（未實作）

程式基準 `2228fe8`。使用者提出將第五關改為臨檢發現通緝犯，以簡化繞行及交接。
新增[討論草案](../police-checkpoint-proposal.md)：五項主要手動操作、兩套直路配置、兩台重機的角色選擇、
四邊取景候選、主體大小目標，以及新版狀態／Effect 整合與驗證計畫。這些尚未確認或實作。

本次核對設計／模型清單、E01～E09、police 的 version 1 Schema／startup、任務差異表、共用 Node adapters／fixtures、
四個手動頁與正式／開發瀏覽器入口。既有入口目前仍對應追捕玩法，新版需更新 fixture 與案例，不能計為已覆蓋。
只新增提案及追加本段歷史，未修改既有未提交文件內容、遊戲程式、存檔格式、資源生命週期或部署。
提案相對連結與文件格式檢查通過；本次沒有遊戲執行結果，未跑 Node／建置、內建瀏覽器、Playwright 或硬體測試。
四邊取景、車身大小及臨檢流程均為待驗證設計，歷史追捕關卡的測試結果不作為此改版證據。

### 2026-10-28 警察五步臨檢首版

基準 `2228fe8` 加本機未提交變更。使用者確認五步流程後，將第五關改為「警車就位 → 自選重機警戒 → 偵防車到站 → 拉開側門 → 押送出發」。查證、陪同下車、上車、重機領行、車隊清場與恢復通車自動銜接；左右兩套直路配置取代舊街區追捕。沿用既有車型、人物、交通錐與路障，新增臨檢牌及查證圖像。固定取景、四邊必要範圍、新舊車身／門把投影見[設計紀錄](../police-checkpoint-proposal.md)。

E01～E09 及 scene／connection 資源所有權無變更；沒有新增背景 timer 或服務。警察快照由 version 1 升為 2，work 改為五項、保存選中重機與兩種配置；同步 Schema、resume、不變量、fixtures、共用 persistence／services adapters 與上一局摘要 key。舊追捕存檔明確拒絕，不補遷移；完成徽章及靜音偏好沿用。README、PROJECT_PLAN、架構、模型、設計現況、任務差異表與驗證入口已同步。

執行結果：

- `npm run check`：**682 tests，682 pass，0 fail**；TypeScript 與正式建置成功。其後只修正查證提示與字幕的間距，`npm run build` 再次成功。既有大於 500 kB 的 Three.js 共用 chunk 建置提醒仍存在。
- 警察 domain 15 項測試包含兩方向 × 兩台重機 × 兩種車型的五步完成、取消／部分工作續玩、點按不開門、舊手指交接隔離、自動計時及版本拒絕。幾何以含車輪的保守車體外框逐段核對交接、離場及等待人物淨空；縮短路線後的最末小段拖動亦經瀏覽器重現修正。
- Codex 內建瀏覽器，Vite `127.0.0.1:5174`、`dev=1`：桌面 1280 × 800（canvas 980 × 800）配置 0／小客車／二號重機，從重機段走至完成；直向 390 × 844（canvas 390 × 619）配置 1／受檢廂型車／一號重機，從警車停靠走至完成與重玩換向。檢查了兩方向側門、等待／上車、領行與清場、五步完成指示、部分車門重載、HMR 保留進度。車門把手偏下 44 px 點按沒有進度，拖動可開門，重載後保留 `0.223544…` 部分進度。
- `effect-storage.html`，警察：開發與正式模式的有效 fixture 均恢復 `guard=0.45`、二號重機，pagehide 各同步寫入一次、版本 2；正式模式 version 1 追捕 fixture 產生預期 Schema 診斷並開新局。正式模式寫入／刪除拒絕仍可拖動至 `guard=0.625712…`，無 error，儲存警告保持有界。這些是隔離測試資料。
- 正式 preview：原 `127.0.0.1:4173` 載入較舊 PWA 快取，因此不計為新版驗證。`127.0.0.1:4175` 確認九張選關卡片及新說明、一般模式警車部分進度重載與重機／查證／接送；另檢視實際 canvas 320 × 568 與 844 × 390 的到站姿態。最後從乾淨來源 `localhost:4175` 載入最終 `/assets/index-DCKf2z6v.js`，與 dist 相符，再走警車／重機／查證，量得查證圖像與字幕間距 12 px。單一 canvas，正常遊玩未見 console warning／error。
- 更新 CI 的 police 與 development Playwright 案例，覆蓋左右配置、直接選重機、查證提示不壓字幕、寬容車門抓取、續玩、上車、完成與重玩；本機依專案規則**沒有執行 Playwright**。

限制：內建瀏覽器使用滑鼠操作與尺寸模擬，未驗證實體手機觸控、幼兒試玩或裝置效能；沒有在最終正式來源重走全部配置完整通關，沒有重跑其他八關完整遊戲、runtime／startup／autosave 故障頁全套或 PWA 離線／更新套件。矮畫面的車體為保留 HUD 淨空而比舊版小，已在設計表列明。這次沒有修改快取策略，沒有 commit、push 或部署；現有未提交的文件整理與手動入口改動保留。

### 2026-10-28 警察車輛與多車臨檢補充提案（未實作）

基準 `2228fe8` 加先前本機臨檢首版及既有未提交變更。本次回應使用者對進度圖示、受檢車與偵防車同型、受檢車數及新增協作車種的意見；核對現行 UI、模型清單、拖吊車／計程車／材料平板車來源及既有設計與 Effect 契約。
在[臨檢設計](../police-checkpoint-proposal.md#下一版討論車輛任務列與多車臨檢待確認)追加待確認方案：車輛任務列、三台依序受檢車、通緝車改用小客車、平板拖吊車收尾，以及交通管制車候選。列明五步自動拖吊與六步手動拖吊的差異，補齊四邊取景、資源、取消、部分進度、存檔版本與驗證規劃。
只追加文件，遊戲與模型尚未修改；本次檢查文件相對連結及格式，沒有重跑 Node、build、內建瀏覽器或 Playwright。首版測試結果不作為新增車流／拖吊已驗收的證據。

### 2026-10-28 警察六步臨檢與平板拖吊

基準 `2228fe8` 加本機未提交變更。使用者確認四組車輛任務列、三台依序受檢車與第六個手動拖吊任務。一般車為既有計程車及載貨平板車，第三台固定為通緝小客車；偵防車與受檢車輪廓分開。幼兒拖平板拖吊車倒車對位，之後自動放板、絞盤裝車、升板固定及離場。相機保留五步版的固定視角，臨檢位偏移以容納原尺寸拖吊車與斜板。設計、四邊取景及實體車寬見[當前設計紀錄](../police-checkpoint-proposal.md)。

警察快照升為 version 3，新增三車查驗索引、一般車順序、第六項 work 與拖吊階段／時鐘；上一局摘要 key v3，版本 1／2 明確拒絕。同步 Schema、resume、不變量、adapters、fixtures 與 CI 案例。E01～E09、資源 scope、700 ms autosave、同步 pagehide、取消與可選音效契約不變。原交通拖吊車、轉運站計程車、碼頭貨物抽成 runtime 純模型，原模組保留匯出；逐一比較 HEAD 原函式內容，三者原樣一致。

執行結果：

- `npm run check`：**688 tests，688 pass，0 fail**，TypeScript 與正式 build 通過；既有 Three.js 共用 chunk 大於 500 kB 的提醒仍存在。`node --check` 通過 police 與 development CI specs。
- 警察 domain／幾何共 **21 項**：八種方向／重機／一般車序組合的六步完成，取消／部分工作／重載、查驗序列不重複放行、版本 1／2 拒絕、四車卡完成時機、拖吊輪胎接地與裝載連續性。新增實際模型外框遍歷車流、交通錐、降低平板／斜板及載車，六種 canvas 尺寸核對全車及全開門取景；原人物／車隊交接粗外框檢查保留。
- Codex 內建瀏覽器正式 preview `127.0.0.1:4176`，載入 `/assets/index-BzP2fjV4.js` 與 dist 相符。桌面 `1280×800`，配置 0／計程車先／bike0，完整六步通關；第二台載貨車查驗中重整後仍為索引 1。門把下方 44 px 單點無進度，拖動後 `door=0.143855…` 重整原值保留。拖吊倒車 `recover=0.251428…` 重整後原值保留，裝載初段重整後接續，完成存檔不重播；再玩換為配置 1／貨車先。
- 同一正式 preview，直向 `390×844`，配置 1／貨車先／bike1，完整六步通關至四車卡勾選及 100%。直接拖第二台重機後重整保留選擇；檢視貨車、通緝小客車、近側門、上車、拖吊倒車與降板，車體完整且未壓住操作 HUD。兩次正式通關未見 console warning／error；使用滑鼠拖拉，未把尺寸模擬視為實體觸控測試。
- Vite 開發模式 `127.0.0.1:5174`：檢查裝車前與小客車爬上斜板姿態，裝載中重整仍在 tow-load 並接續離場。配置 1／貨車先的拖吊部分進度 `0.572000…` 經 `main.ts` HMR 後原值保留，單一 canvas。
- 共用模型原關代表畫面：轉運站 choose 的計程車、碼頭 transport 的六輪貨車／兩箱貨物、交通 hook 的平板拖吊車及降低斜板，模型正常。所有受影響 mission 的共用生命週期、保存、服務與 domain 檢查包含於全套 Node；沒有完整重玩這三關。
- `effect-storage.html` 隔離正式模式：版本 3 有效部分重機 fixture 恢復；pagehide 同步寫入一次，顯示版本 3。版本 2 五步 fixture 產生預期 Schema 診斷並開新局。寫入／刪除拒絕仍可把重機從 `0.45` 拖至 `0.610726…`，error 0，儲存診斷有界。
- README、PROJECT_PLAN、架構、模型清單、Effect 任務差異表、驗證入口與設計現況同步；保留既有歷史紀錄與舊提案錨點。

限制：本機依專案要求沒有執行 Playwright，CI 案例只更新並檢查語法；未驗證實體手機觸控、幼兒試玩、硬體效能、其他八關完整遊戲、runtime／startup／autosave 故障頁全套或 PWA 離線／更新套件。沒有 commit、push 或部署；既有未提交文件整理及手動頁改動保留。

### 2026-10-28 警察重機與偵防車進場動畫

基準 `2228fe8` 加本機六步臨檢與既有未提交變更。警車就位後，兩台重機錯開 0.25 秒從畫外駛入，2 秒後停妥開放選擇與拖動；三車查驗結束後，偵防車沿前側道路由畫外駛入，1.8 秒後停妥才交給玩家。兩段皆沿用固定相機、既有模型與手動起點，不增加第七個操作。[關卡設計原則](../mission-design.md#車輛進出場與交接)新增連續進場、完整入鏡、停妥後交接、續玩與取消要求；[臨檢設計](../police-checkpoint-proposal.md#進場動畫與交接)補齊時間、四邊取景與存檔規則。

新增 `bikes-arrival`、`van-arrival` 自動 phase，沿用 session frame／domain elapsed，沒有新增 timer、服務或資源所有權。E01～E09 不變。快照維持 version 3：沒有新增必要欄位，也沒有改變既有 phase／work 的意義；先前完整有效的 version 3 待命／操作快照直接續玩，不倒退補播，新進場快照保存並接續 elapsed。版本 1／2 仍拒絕，沒有遷移。共用 persistence adapter 新增兩段進場的中途快照；README、PROJECT_PLAN、架構、Effect 差異表及驗證入口同步。

執行結果：

- `npm run check`：**690 tests，690 pass，0 fail**，TypeScript 與正式 build 通過；既有 Three.js 共用 chunk 大於 500 kB 的提醒仍存在。兩份受影響 CI spec 的 `node --check` 通過。
- 警察 domain／幾何共 **23 項**。新增兩方向進場的中途 resume、進場期間拒絕操作、舊手指隔離、停妥前後姿態連續；實際模型在六種 canvas 尺寸核對整車從畫外開始、可見部分避開 HUD、結束時完整入鏡並與手動起點一致。原六步完成、交通錐／人物淨空與拖吊檢查仍通過。
- Codex 內建瀏覽器 Vite：桌面 1280×720（canvas 980×720）檢視配置 0 的兩台重機錯開進場及偵防車左側進場；手機尺寸 390×844（canvas 390×619）檢視配置 1 偵防車從右側進場、停妥後提示才顯示。進場觸發後重整可繼續到待命階段；手機進場後拖動偵防車，重整保留 `arrive=0.3097857142857018`。
- 正式 preview `localhost:4176` 載入 `/assets/index-BBaCwuH8.js`，與 dist 相符；桌面 1280×720，配置 1 從警車停靠自然銜接重機畫外進場、手動警戒、三車查驗、偵防車待命，再手動停靠至開門。單一 canvas，未見 console warning／error。驗證後還原 viewport override，保留本機預覽。
- CI police 案例補上兩段進場的無提示與 reload 交接；development 案例補上凍結時鐘下的進場中途 reload／HMR、elapsed 與 work 保留。本機依專案規則**沒有執行 Playwright**，語法通過不等於瀏覽器案例通過。

限制：本次內建瀏覽器沒有精確凍結兩段進場的中途時鐘，數值相同的中途續玩由 Node 檢查，精確 HMR／reload 瀏覽器案例留待 CI 執行。沒有重跑後半段完整拖吊、所有配置完整通關、其他八關、手動故障頁全套、PWA 離線／更新或實體手機觸控；前次六步驗證保留為前次結果。沒有 commit、push 或部署，既有未提交變更均保留。

### 2026-10-28 警員走向小客車與陪同銜接

基準 `2228fe8` 加本機六步臨檢與進場動畫及其他既有未提交變更。第三台車查驗原先直接將警員從待命點改到車旁，現改為小客車停妥後步行靠近，2.9 秒到位才顯示查驗圖像及舉手；陪同到等候區、等待偵防車與上車也使用連續位置。實際外框檢查發現原候選站位會碰到全開車門，已移至車門外。保留既有模型、固定相機、三車時間、六項手動操作及 version 3；純 `officerPose` 由原 elapsed 推導位移、起伏及擺臂，沒有新欄位、資源、timer、服務或 E01～E09 例外。

- `npm run check`：**692 tests，692 pass，0 fail**，TypeScript 與正式建置成功；原 Three.js 大型 chunk 提醒仍存在。警察 domain／幾何共 **25 項**，新增逐小段位置連續、查驗先後、兩方向中途 resume、等候／上車交接，以及真實人物模型對小客車全開門、兩種重機選擇及六種 canvas 投影的檢查。共用 persistence adapter 增加警員走向車旁、陪同及上車中的有效快照。
- Codex 內建瀏覽器 Vite `127.0.0.1:5174`：桌面 1280×720（canvas 980×720）配置 0 檢視查驗、陪同及等候；手機尺寸 390×844（canvas 390×619）配置 1 在「警員走到車旁」時重整，畫面續接步行，再手動停靠偵防車、開門並檢視上車。手機新站位與路徑皆可見，未見 console warning／error，結束後已還原 viewport override。
- 正式 preview `127.0.0.1:4177` 載入 `/assets/index-BDv6KB1M.js`，與本次 dist 相符；1280×720 由警車停靠、重機警戒自然進入三車查驗並到偵防車待命，正常來源未見 console warning／error。正式版採樣未捕捉到短暫的走向車旁畫面，不將該次正式流程當成步行畫面驗收；步行視覺證據為上述 Vite 檢查。
- development CI 新增第三台查驗的中途 HMR／reload、到位前隱藏查驗圖像與到位後顯示、接回下一項操作；`node --check` 通過，本機依專案規則**沒有執行 Playwright**。一般正式 CI 流程的階段及時間未變，保留既有入口。
- 關卡設計原則補入人物移動／到位後提示規則，臨檢設計補入步行時間、連續等候／上車及四邊取景說明；Effect 差異表與驗證入口已同步。相關相對連結及 `git diff --check` 通過。

限制：精確中途 HMR／reload 的時鐘比較由 Node 與待執行 CI 案例涵蓋，本次瀏覽器沒有凍結時鐘。未重跑六步完整通關、其他八關、故障頁全套、PWA 離線／更新、實體手機或幼兒試玩。沒有 commit、push 或部署，既有未提交變更保留。

### 2026-10-28 重機二選一提示提案（未實作）

基準 `2228fe8` 加目前本機警察改版及既有未提交變更。核對 police session／scene 的 `preferred`、可操作集合與命中規則，以及共用 drag-hint 的完整示範週期；確認兩台皆可選，但未操作時小手預設持續示範一號。
依使用者要求，於[臨檢設計](../police-checkpoint-proposal.md#重機二選一提示提案未實作)記錄「兩台同時標示可選＋單一小手輪流完整示範」建議，包含替代方案取捨、抓取停止輪播、零進度取消／部分進度續玩、減少動態模式、四邊取景及 Effect／驗證計畫；[設計原則](../mission-design.md#多選一的可選提示與手勢示範)新增通用要求及提案清單項目。

本次只改文件，提示尚未實作；E01～E09、Schema、快照與模型均無變更。本次新增／修改段落的相對連結、章節錨點與空白格式檢查通過，核對本回合開始前的 `src/`／`tests/` 內容雜湊未變，歷史僅末尾追加。未執行 Node／build／內建瀏覽器／Playwright 或幼兒試玩；既有執行數字不作為本提示方案已驗收證據。沒有 commit、push 或部署。

### 2026-10-31 第十關列車轉乘接入 E01～E09

基準 `1de25db` 加本次列車轉乘與共用入口未提交變更。新增獨立 domain／scene／session／persistence／services／startup，`rail-transfer` 靜態 lazy 分支、選關與 SVG，沿用已存在的資源 scope、同步 storage、Context／Layer、六階段 startup 與受監督 700 ms autosave，沒有新契約例外或背景服務。四種列車、兩個轉乘方向、兩個獨立接車順序與固定四月台的設計、模型來源、四邊取捨見[關卡設計](../rail-transfer.md)。

快照 version 1：完整 round、已離站順序、當前列車、部分行駛／滑門、自動接手與時鐘；恢復解除 pointer／未提交停留，保留合法部分工作及已提交自動行駛。Schema、domain 不變量與 fixture 同步登記；舊格式、缺欄位或矛盾狀態開新局，不遷移。正式／開發及上一局 key 獨立；輸入、提示、同步最後保存由 connection 持有，audio 與 scene 屬呼叫端任務 scope，沿用獨立 finalizer 與清理順序。

執行結果：

- `npm run check`：**744 tests，744 pass，0 fail**，TypeScript 與正式 build 通過；新關 22 個 domain／投影案例包括兩方向 × 兩配置 × 兩組獨立順序的 16 條完整流程。全十關共用 Node adapters、fixtures 與實際 runner 均已接入。共用 Three.js chunk 大於 500 kB 的既有類型提醒仍存在；PWA 產出 65 precache entries、1202.56 KiB。
- 四個手動故障頁皆可選新關。內建瀏覽器 Vite `127.0.0.1:5174`，1280×720 與 390×844：runtime 的同步音效失敗後重試成功、close＋logger 失敗後仍回到選關（context 1／closed 1／canvas 0／Mission failed 0／unhandled 0）；rAF 故障後一次任務失敗、零 canvas、零未處理錯誤。
- storage：正式／開發有效 `door=0.4` 與 version 1，pagehide 同步寫入嘗試各一次；兩種 mode 的 version 0 皆安全開新局。正式 set 拒絕仍保留部分門，開發 getter 拒絕仍啟動，error 0。首次正常正式案例在 connection 尚未完成時過早按 pagehide，沒有當作成功；等待首幀狀態就緒後重測確認一次同步寫入。
- startup：正式模式六階段 success，開發 scene 故障及正式 connect 故障各一次 failure；失敗後零 canvas、零未處理錯誤，沒有把正式存檔模式當成正式 build。
- autosave：正式／開發凍結 rAF，各 2.6 秒觀察為四次寫入／零動畫；hidden 樣本為零週期寫入，visibilitychange 與 pagehide 各同步一次。正式 clone 失敗與開發正常運行中的 frame 失敗各只回報一次 Mission failed，canvas 0／pending frame 0／unhandled 0。凍結時注入 frame 失敗的首次嘗試使內建瀏覽器觀察腳本出錯，未列為通過；另以乾淨 run、正常動畫重測 frame 邊界。
- 實際遊玩完成 `outbound/layout=0`，輕軌 → 捷運 → 高鐵 → 區間車，全程整車離場、六人轉乘、徽章及反向重玩。部分門 `0.44444444444444453` 經 reload／HMR 保留，單一 canvas；另檢查 `city/layout=1` 的手機開發配置與下車路徑，未稱該局完整通關。
- 正式 preview `127.0.0.1:53110` 載入 `/assets/index-CWKmbEtB.js`，與 dist 相符。原 `127.0.0.1:4173` 為舊 service worker 的九關畫面，未當成新版本結果；使用乾淨本機來源且未刪除舊來源資料。新正式輸出檢查選車、靠站、滑門與重載。
- CI 的 `rail.spec.mjs`、development spec、減少動態案例、PWA 十關清單與 `testMatch` 已維護，相關 `node --check` 通過。本機依專案規則**沒有執行 Playwright**。

限制：未執行全部四配置的瀏覽器完整通關、PWA 離線／更新、實體手機觸控、可聽音訊、長時間裝置效能或幼兒試玩；手機尺寸與滑鼠操作不代替硬體觸控。十關 Node 回歸不代表其他九關已重新逐關手動通關。未 commit、push 或部署。

### 2026-11-01 列車轉乘的六組目前版快照與終點續接

基準仍為 `1de25db` 加第十關及本次未提交內容。`round.direction` 的目前版 enum 從兩種擴為六種先到列車組合，原 `city`／`outbound` 意義、完整欄位及 version 1 不變；Schema、domain 驗證、上一局記憶與 fixtures 同步。只接受完整目前版本，沒有增加舊版遷移。新局不重複上一組，左右配置獨立；兩組的先後順序仍由幼兒選。

短行程中斷後依剩餘距離降低續拖門檻；行駛或車門已到終點的完整 v1 快照，保留原步驟，下一個新手勢正常放手即可接續。取消及 resume 不自行提交，起點點按仍不開車。domain／手勢維持普通 TypeScript，connection 仍擁有 pointer 與保存；E01～E09 的 scope、資源所有權、錯誤傳播、同步最後存檔、700 ms autosave 與清理順序沒有改動。

- `npm run check`：**785 tests，785 pass，0 fail**，TypeScript／正式 build 通過；列車 63 個 domain／手勢／模型／投影案例含六組 × 兩配置 × 兩組獨立順序的 48 條完整流程。共用 Schema adapter 收錄全六組／全階段，保留原兩種目前版快照；CI 六組及中斷案例已維護並通過語法檢查，本機沒有執行 Playwright。
- 內建瀏覽器 390×844 的隔離正式存檔：輕軌剩 25%（6.66 px）重載後續拖完成，剩 1% 成功接續，已到終點的新手勢放手可完成，無 warning／error。原使用者分頁實測 `exit/ready/travel=1/selected=tram/order=high-speed,regional`；同來源保留存檔載入修正後，輕軌離站、接續到捷運，順序為 `high-speed,regional,tram`、canvas 一個、無 warning／error。
- 正式網路預覽 `/rail-transfer-preview#rail-transfer` 的 `/assets/index-Dki3liFp.js` 與 dist 相符。此路徑避免本機舊 worker 的根頁快取；沒有刪除 storage／worker 或更改正式 PWA 策略。建置保留共用 Three.js chunk 大於 500 kB 的既有類型提醒。
- Vite 1280×720 實際完成 `hsr-tram/layout=1` 的高鐵 → 輕軌 → 區間車 → 捷運，100% 完成、canvas 一個、無 warning／error。其餘組合沒有逐組瀏覽器通關。

詳細玩法、四邊取景、混合組合的瀏覽器範圍及限制見[本次紀錄](../rail-transfer.md#2026-11-01-出發中斷修復與六組入場)。未重跑四個 Effect 手動故障入口、PWA 離線／更新生命週期、全部組合瀏覽器通關、實機觸控或可聽音訊；前次故障驗證仍是前次結果，沒有改寫既有歷史數字。未 commit、push 或部署。

### 2026-11-05 消防預錄語音的 Scope 與離線核對

基準 `fd3608b` 加本次未提交內容。消防 connection 以 `Effect.acquireRelease` 擁有單一 HTML Audio 播放器，沿用 E01／E04：獨立 finalizer、手勢內同步 play、立即觀察 Promise、可選播放失敗及取消後忽略晚到結果。移除事件、停止、清除 src、load 中止載入以 `releaseAll` 全部嘗試，錯誤不跳過其他資源釋放。phase 替換、靜音、hidden／pagehide、重玩與 Scope 離場皆有明確處理；到場／收梯／出發旁白可念完後接最新提示。閒置提醒沿用 frame 的 dt，沒有新 timer／Fiber；目前 v1 存檔、800 ms autosave、同步保存、domain 邊界及其他九關聲音行為不變。

17 句 Gemini `gemini-3.8-flash-tts`／`Sulafat`，共 68.00 秒、3,367,972 bytes WAV，涵蓋 13 階段、介紹、閒置教學及剩餘救援對象。台詞／設定／cue／音檔 SHA-256 與獨立轉錄證據綁定；CI 不讀 key、不連網、不重錄。轉錄使用 Gemini `gemini-3.1-flash-lite`，擔架與上車兩句另以 OpenAI `gpt-transcribe` 複核同音詞，皆未提供原台詞；「屋簷」與收梯句的疑義候選未採用，補讀音指令後重錄通過。流程與限制見[語音核對指南](../effect-verification.md#消防預錄語音與-ci)。

- 最後一次 `npm run check`：**797 tests，797 pass，0 fail**；TypeScript 與正式 build 通過。17 句離線核對 **23 ms**（不含 Node／npm 啟動，依機器變動）。新增錯誤注入涵蓋台詞／設定／音檔變更、缺檔及過期轉錄；Scope 整合測試確認部分 connection 初始化、取消且保存／音效清理失敗、frame／HUD 失敗均釋放語音 src 及監聽。播放器另驗 pause 失敗仍完成其他清理、同步失敗、autoplay 拒絕、晚到結果、靜音／hidden、提示去重與自動旁白交接。
- Codex 內建瀏覽器 Vite `127.0.0.1:5174`、390×844：完成旁白重播、靜音、重播開聲、重玩介紹、實際拖消防車、接水、按住滅掉一個地面火點、重載保留目前步驟。旁白顯示 playing／muted，無 warning／error；沒有宣稱本次重新完整通關。
- 正式 preview `127.0.0.1:4174`、1280×720：DOM 入口 `/assets/index-Jz6fWjur.js` 與 dist 相符；確認所有 17 WAV 都在 precache。**停止該預覽伺服器後**重載、重播消防介紹，實際拖車進入 hose，再播放原先未播放的水管提示，狀態 playing；回選單後 canvas 0，無 warning／error。結束後恢復預覽服務。桌面與手機提示按鈕／文字皆無遮擋；相機、模型及四邊裁切沒有改動。
- fire／PWA Playwright CI 案例已維護，`node --check` 通過；本機依專案規定沒有執行 Playwright。建置保留既有共用 Three.js chunk 大於 500 kB 提醒。

限制：未驗實體裝置觸控／喇叭輸出、Safari 媒體政策、全部救援順序完整通關、PWA 更新生命週期、全部四個手動故障頁或幼兒試玩。ASR 匹配與瀏覽器 playing 不代表人耳已驗收口音／聲調／溫柔程度；雜湊也不能自動理解未改 cue 的玩法語意變更。未 commit、push 或部署，既有歷史結果未改寫。

### 2026-11-05 九關預錄語音 Effect 整合（音檔待補）

- **版本與範圍**：基準 `b1d57db`、專案 0.1.0，加本機既有消防語音及本次其他九關修改。九關 session 新增 connection Scope 的單一 Audio 資源，使用 `voice-controls` 的 `Effect.acquireRelease` 與共用 `mission-narration`；消防維持其閒置提醒控制器。這次涉及 E01／E02 資源所有權與獨立清理、E04 可選播放降級。沒有新增 timer／Fiber、存檔欄位、Schema 遷移或 autosave 策略。
- **行為**：介紹、目前操作及已提交成功由純 domain narration 決定；操作替換只保留最新提示，新手勢取消舊介紹／回饋。重玩／開發重設不製造成功事件，續玩不重播歷史回饋。語音使用既有靜音偏好，hidden／pagehide 停播、pageshow 回到目前提示；最後存檔後釋放媒體，清理失敗不跳過其他 finalizer。
- **資產狀態**：消防 19 條的來源、錄音與轉錄雜湊仍有效；九關新增 132 條尚未錄製。Gemini 回覆 TTS 免費每日 10 次額度已用完，使用者決定先完成程式／文件，待額度恢復補錄。通用生成指令可接續缺項、驗證相同錄音後重用，日額度耗盡立即停止。CI 擴為十關離線核對，空 manifest 不放行；沒有宣稱此次語音已全部可播放。
- **Node／建置**：完整 `npm test` 831 項通過；清理與共用設定整理後的 98 項針對性驗證、最後的 28 項修路／cue／雜湊驗證通過。`npm run build` 通過；`npm run check` 實際執行並在預期的九關缺錄音檢查失敗，Node 與建置另外執行，不能記為整體 check 通過。全部 connection lifecycle 已檢查單一媒體及故障／取消後監聽、src、load 釋放。
- **瀏覽器實測**：內建瀏覽器的既有 5174 開發服務逐一驗證九關進入、目前提示、缺錄音降級、靜音與離場；九關手機 390×844 喇叭均為 44×44 且在畫面內。列車手機實際靠站、開門提示交接與半開 0.5 重載保留通過。4174 正式 preview 實測的建置為 `index-BZAdIAqy.js`，消防播放狀態為 playing、碼頭缺檔為 unavailable 且遊戲正常，無 console error／warning。既有相機、場景及動線未修改。
- **限制與補驗**：最後修路鍵盤／點選中斷舊旁白的小修經 Node 與 `index-BwU2EhKd.js` 建置核對，未另重跑瀏覽器。新 WAV 尚缺，未驗證其聽感或正式離線語音；新增 narration／PWA CI 案例只有登記與語法核對，本機未啟動 Playwright。沒有執行九關完整通關、真實 iPad／Android 觸控或新的四個手動故障頁全矩陣。補錄命令、關卡清單、未完成事項及新增關卡規則見[語音指南](../voice-narration.md)。

### 2026-11-07 消防語音獨立提交驗證

以 `b1d57db` 為基準整理消防單關提交，包含 19 句已核對的 Gemini／Sulafat 預錄語音（含滅火與上籃成功回饋）、connection Scope 播放、重播／靜音、獨立轉錄證據、離線雜湊 CI 及 WAV 預快取。提交範圍只登記消防語音；其他九關的擴充與待錄資源保留在工作區，不混入本次提交。本次分拆沒有更改既有 E01／E04 行為、Schema 或 autosave 策略，前述歷史驗證數字保持原樣。

對與提交內容相同的獨立檔案樹執行 `npm run check`：19 句離線雜湊核對通過（20 ms）、805 tests／805 pass／0 fail，TypeScript 與正式建置通過；入口為 `index-74ulUxna.js`，預快取 86 項、4820.46 KiB，19 個 WAV 全數列入。生成指令與 fire／development／PWA 測試檔的語法、設計文件本機連結也已核對。

Codex 內建瀏覽器在正式 preview `127.0.0.1:4176` 確認上述入口，重播為 `playing`、靜音為 `muted`；停止 preview 伺服器後重載並重播，仍為 `playing`，回選單後 canvas 為 0，無 warning／error。本次未重新執行 Playwright、全部救援順序、實機觸控／喇叭或人工口音試聽；既有較完整互動證據與限制仍見 2026-11-05 紀錄。

### 2026-11-09 修路語音獨立提交驗證

以 `41c5bbd` 為基準整理修路單關提交，包含修路 13 句、共用 scoped 語音控制器、修路 cue／事件、重播與音效偏好、獨立轉錄與離線雜湊核對，另保留已發布的消防 19 句。其他八關的擴充與不完整資產留在工作區。提交版本的 `npm run check` 通過：32 句離線核對（13 ms）、816 tests／816 pass／0 fail、TypeScript 與正式 build；入口 `index-CTNvdV12.js`，預快取 100 項、7037.49 KiB，32 個 WAV 全數列入。narration／PWA CI 測試語法通過；本機未啟動 Playwright。

Codex 內建瀏覽器在正式 preview `127.0.0.1:4177` 驗證新版入口、介紹重播 `playing`、鍵盤挖起／裝車，以及完成時出現「成功了！」後切回挖土提示。首次開頁沿用舊 worker；關閉舊頁再開啟後正常換成新版。停止 preview 伺服器後重載仍保留已裝車進度，提示重播為 `playing`，並能繼續挖起、裝入下一塊。靜音為 `muted`，離場後零 canvas，無 console warning／error。工具在第二次裝車的短回饋觀測時逾時，因此沒有聲稱已捕捉該句與 `playing` 同時存在的離線畫面；成功事件及播放排程另由 Node 測試核對。

限制：本次未重跑整關通關、手機／真實觸控硬體、Safari 媒體政策或人工口音試聽。本次沒有改相機、模型、動線或四邊裁切，新增按鈕沿用 44×44 規格。ASR 與 `playing` 狀態不等同人工聽感驗收。

本次發佈的修路 session 新增 connection Scope 語音資源，透過 `voice-controls` 的 `Effect.acquireRelease` 與 `mission-narration` 沿用 E01／E02 獨立清理及 E04 可選播放降級。純 domain plan 選擇拖曳／鍵盤提示與已提交成功；背景、靜音、取消和重載不補播歷史回饋。沒有新 timer／Fiber、存檔欄位、Schema、autosave 或既有消防控制器變更；任務差異表、設計清單及驗證入口已同步。原有歷史結果保留。

### 2026-11-11 蓋房子語音獨立提交驗證

以 `e715442` 為基準整理蓋房子單關提交，包含 10 句、純 domain 的 cue／成功事件、connection Scope 播放、重播／靜音，以及台詞／配音設定／音檔雜湊與獨立轉錄證據；消防與修路維持原本的 32 句。其他七關的擴充及不完整資產留在工作區，不混入提交。

與提交相同的獨立檔案樹通過 `npm run check`：42 個語音條目離線核對（22 ms）、818 tests／818 pass／0 fail、TypeScript 與正式 build。入口 `index-Blx0CZJ9.js`，預快取 111 項、8843.12 KiB，包含全部 42 個正式 WAV。narration／PWA CI 入口已加入蓋房子並通過語法核對；本機依專案規定未執行 Playwright。

Codex 內建瀏覽器在 Vite `127.0.0.1:5186` 驗證新的澆灌句與吊鉤取貨句重播為 `playing`，靜音為 `muted`，由澆灌切到吊裝後提示正確；390×844 手機的重播按鈕為 44×44 且在畫面內。原 5175 來源載入舊快取，因此改用乾淨測試來源，沒有刪除原來源資料，也沒有把舊畫面當成新版本結果。正式 preview `127.0.0.1:4178` 的 DOM 入口與上述 build 相符，介紹可重播；停止該 preview 伺服器後重載，保留砂石階段並播放先前未播放的操作提示，狀態 `playing`，靜音為 `muted`。開發及正式頁離場後皆零 canvas、無 console warning／error；測試尺寸已還原，測試服務已停止。

限制：本次沒有重跑整關通關、全部房型／配置、快速換關矩陣、四個手動故障入口、實機觸控／喇叭、Safari 媒體政策、PWA 更新生命週期或人工口音試聽。開發跳階不代表完整通關，ASR 與 `playing` 不等同人耳驗收。相機、模型、動線及上／下／左／右裁切未改，桌面與手機主體大小沿用原設計。

本次發佈的蓋房子 session 透過既有 `voice-controls` 的 `Effect.acquireRelease` 取得單一播放器，由 connection Scope 擁有，沿用 E01／E02 獨立清理與 E04 可選播放降級。最後存檔後釋放媒體，DOM 監聽依 AbortSignal 清理；純 domain plan 分辨吊鉤取貨／帶貨放置，以及澆灌、安裝、停車的已提交成功。重玩、背景、靜音與重載不補播歷史回饋；沒有新 timer／Fiber、存檔欄位、Schema 遷移、autosave 策略或共用播放器契約變更。任務差異表與驗證入口已同步，既有歷史數字保留。

## 2026-11-18 交通救援預錄語音整合

基準 `e4be1c6` 加交通救援獨立提交：18 句 Gemini／Sulafat 語音、純 domain cue／成功事件、connection Scope 的既有 `voice-controls`／`mission-narration` 播放、手勢解鎖、靜音／背景取消、重載與離場清理。共用 E01～E09 契約不變；沒有新增 timer／Fiber 或存檔欄位，最後存檔後獨立釋放語音。任務差異表與 lifecycle／narration／PWA 入口同步登記。

獨立提交樹 `npm run check` 通過：60 句離線雜湊核對、820 tests／820 pass／0 fail、TypeScript 與 build。內建瀏覽器驗證交通接送提示重播、手機 44×44、重載、靜音及零 canvas 離場；正式版本介紹與停止伺服器後的警車提示皆為 `playing`，無 console warning／error。未執行本機 Playwright、完整通關、全部故障／配置矩陣、真實觸控與人工口音試聽。完整版本、入口與限制見[語音紀錄](../voice-narration.md#2026-11-18-補齊交通救援並獨立提交)；其他六關的未完成語音不在此提交與核對範圍。

## 2026-11-19 碼頭搬貨預錄語音整合

基準 `722dfca` 加入碼頭 17 個語音條目。碼頭 session 透過既有 `acquireVoiceControls` 取得播放器，由 connection Scope 在最後存檔後釋放。純 domain plan 依裝卸方向、吊鉤及堆高機的載貨狀態選句，停妥、吊起與放妥按已提交的事件播報。沿用重播、取消、共用靜音與失敗降級契約。存檔版本及排程沿用原設計。

提交版本的 77 個語音條目、822 項 Node 測試、型別檢查與建置均通過。瀏覽器實測涵蓋裝卸提示、重載、靜音、離場及正式版本離線重播。Playwright 入口已登記供 CI 執行。詳見[本次語音驗證](../voice-narration.md#2026-11-19-碼頭搬貨)。

## 2026-11-23 山路搶通預錄語音整合

基準 `91faa95` 加入山路 15 句語音。山路 session 透過 `acquireVoiceControls` 取得單一播放器，由 connection Scope 在最後存檔後釋放。台詞依挖斗載石、鏟裝機載土及停妥狀態選擇，推土、挖起、裝車與清掃在對應工作完成時播報。重播、靜音、背景取消及續玩沿用共用控制器，存檔仍為版本 3。

六關的台詞、音檔與轉錄紀錄核對、825 項 Node 測試及建置通過。山路已登記於 narration 與 PWA 瀏覽器測試。本次驗證範圍與限制見[語音紀錄](../voice-narration.md#2026-11-23-補齊山路搶通)。

## 2026-11-25 乘客轉運站預錄語音整合

基準 `18d9ce1` 加入乘客轉運站 15 句預錄語音。session 沿用 `acquireVoiceControls`，由 connection Scope 管理單一播放器，離場時釋放。語音依實際接送車種、選車順序與操作階段切換，裝行李的動畫完成後才播報成功。存檔沿用版本 4。

七關 107 個語音條目、829 項 Node 測試、型別檢查與正式建置通過。轉運站已加入重播與 PWA 離線瀏覽器測試入口。詳見[本次語音驗證](../voice-narration.md#2026-11-25-補齊乘客轉運站)。

## 2026-11-27 小小警察隊預錄語音整合

基準 `9f220d4` 加入警察關卡 14 個語音條目。session 透過 `acquireVoiceControls` 取得播放器，由 connection Scope 在最後存檔後釋放。提示依重機選擇與接送階段切換，拖吊裝載完成後才播報成功。續玩沿用版本 3 的快照，語音播放進度由目前的關卡狀態決定。

八關 121 個條目、831 項 Node 測試及正式建置通過。已登記警察關卡的語音與 PWA 瀏覽器案例。本機播放驗證見[小小警察隊錄音紀錄](../voice-narration.md#2026-11-27-補齊小小警察隊)。

## 2026-11-30 列車轉乘預錄語音整合

基準 `aa1d453` 加入列車轉乘 13 個語音條目。session 沿用 `acquireVoiceControls`，由 connection Scope 在最後存檔後釋放播放器。提示根據可選班次及選中車種切換，開門與目的地上客完成後才提供成功回饋。續玩沿用版本 1 的快照。

提交版本的九關 134 個語音條目、835 項 Node 測試、型別檢查及正式建置通過。CI 的重播案例等到列車進站動畫結束才重播操作提示，PWA 案例涵蓋尚未開啟的列車關卡。本機實測範圍見[列車錄音紀錄](../voice-narration.md#2026-11-30-補齊列車轉乘)。

## 2026-12-01 清潔隊預錄語音整合

基準 `1495154` 加入清潔隊 17 個語音條目。session 透過 `acquireVoiceControls` 取得播放器，connection Scope 在最後存檔後釋放語音資源。操作提示依車種與桶別選句，掛桶及收妥回饋等到動作完成才播放。續玩從版本 2 的快照恢復目前提示。

提交版本的十關 151 個語音條目、839 項 Node 測試、型別檢查及正式建置通過。清潔隊已納入共用生命週期、重播與 PWA 離線測試入口。瀏覽器實測範圍見[清潔隊錄音紀錄](../voice-narration.md#2026-12-01-補齊清潔隊)。

## 2026-12-03 乘客轉運站與垃圾車清潔隊 MIDI 配樂試聽版

基準 `ed777f2`，驗證使用當時的本機工作樹，包含既有的語音核對變更。第八、九關在 connection Scope 取得配樂播放器，借用各關 audio Layer 在手勢內解鎖的 AudioContext。播放器擁有 MIDI 讀取與音符節點，沿用 frame 預排樂句，旁白載入／播放時壓低配樂。離場取消讀取並清除預排，靜音與進背景也停止演奏。配樂開關寫入獨立偏好；轉運站與清潔隊繼續使用版本 4、2 的任務快照。編曲來源與實際長度見[配樂紀錄](../mission-music.md)。

- `npm run check` 通過離線語音核對、839 項 Node 測試、TypeScript 及正式建置。新增 MIDI 測試涵蓋三份發布樂譜、樂句交接、混音增益、靜音與前背景、清理、讀取失敗重試及離場後晚到結果。
- 內建瀏覽器在開發服務 5189 驗證小步舞曲、配樂關閉後可重播旁白、偏好跨關、清潔隊兩曲及總靜音。開發跳到垃圾車離場，再經自動交接觀察曲目從《給愛麗絲》換到《少女的祈禱》，回選關正常。
- 正式預覽 4198 完成快取後停止服務，內建瀏覽器以 390×844 重載選單，首次進入兩關都能排播開場曲與語音。三份 MIDI 列入正式 service worker；《少女的祈禱》的車輛交接實測使用開發服務。更新既有 PWA CI 案例核對三份 MIDI 快取與兩關離線開場。
- 本輪查驗播放狀態與增益排程。實機揚聲器音色、兩種接棒次序完整通關、長時間耗電及本機 Playwright 套件未執行。

## 2026-12-04 選關與十關 MIDI 配樂

基準 `ed777f2` 加本機工作樹。十關的 connection Scope 各自持有播放器，借用該次任務手勢解鎖的 AudioContext。選關頁在導航 Scope 取得自己的音訊 context、播放器、事件與 80 ms 排程，離場時停止排程、取消讀譜、停止音符並關閉 context。警察關預載重機插曲，首次拖動時播放一次後回到巡邏主題。各關快照沿用原版本。曲目、編曲來源、演奏時間與音色見[配樂表](../mission-music.md)。

- `npm run check` 通過語音資產核對、840 項 Node 測試、TypeScript 與正式建置；十三份 MIDI 都列在 service worker，總計 17,882 bytes。配樂測試涵蓋十三份樂譜及插曲正常結束、靜音與切背景的行為。
- 內建瀏覽器逐一從選關進入十關，確認出現對應曲名且旁白進入播放。實際將重機拖向出口，插播《大黃蜂的飛行》後回到《撥弦波卡》。從蓋房子返回選關也恢復《小夜曲》。
- 正式預覽 4197 的選關頁完成快取後停止服務；離線重載選關，再首次進入十關確認十一首開場主題。390 × 844 下選關與蓋房子的聲音按鈕皆為 42 px；選關關閉配樂後，蓋房子仍能重播語音，再開啟配樂即演奏《夢幻曲》。
- 瀏覽器核對的是排播狀態與操作。實機揚聲器聽感、長時間耗電及完整通關流程留待實機評估；本機未執行 Playwright 套件。

## 2026-12-04 選關手勢解鎖與消防出勤、完成配樂

基準 `ed777f2` 加本機工作樹。先在內建瀏覽器重現消防與碼頭進場時音符顯示啟用、卻沒有排播曲名，按語音重播才開始。上一輪在重播後查驗，未覆蓋單純點卡片的路徑。這次將 E04 手勢解鎖提前至卡片點擊，導航 Scope 接管待用 context，十關各自的 audio Layer 取走一次。載入失敗、取消、快速改選與 HMR 都有釋放路徑。直開關卡或重載後，按音符一次即可開始。消防出勤及救援改用《威廉・泰爾》序曲終段，進入 complete 時立即從頭演奏《快樂頌》。消防快照維持版本 1。

- `npm run check` 通過資產核對、841 項 Node 測試、TypeScript 與正式建置。新增選關音訊交接測試涵蓋同步 resume、快速改選、單一關卡承接與結束釋放、未領取及 HMR 清理。正式快取列入十四份 MIDI；PWA CI 案例改成先斷言卡片開場曲，再按語音提示。
- 內建瀏覽器逐一點選十關，碼頭另用鍵盤啟動卡片。進關後沒有進一步輸入，即觀察到各自的開場曲。另在獨立開發驗證頁平行監測接至 AudioContext.destination 的增益節點，測得《船歌》及消防出勤主題都有非零波形。這項量測止於瀏覽器輸出端。
- 關閉配樂進碼頭及總靜音進消防時均保持安靜，重新開啟後能播放。消防以開發入口從救護車離場自然進入完成，立即換《快樂頌》；重載完成狀態後按音符續播，重新出勤回《威廉・泰爾》。
- 正式版 4201 快取後停止預覽服務，離線重載選關、首次點選碼頭與消防，兩關都在關內操作前顯示對應曲名。本輪未執行本機 Playwright 套件或實機揚聲器試聽。

## 2026-12-04 碼頭送達與家人入住配樂

基準 `ed777f2` 加本機工作樹。兩關沿用 E04 的關卡播放器與手勢解鎖，依現有進度選曲及預載完成曲。碼頭裝船、卸船都在進入 complete 時由《鐵砧合唱》換《船歌》。蓋房子在家人開始下車時由《夢幻曲》換《D 大調卡農》，步行與完成畫面連續演奏。播放器使用編曲內的 MIDI program change 區分圓號與輕敲聲、鋼琴與弦樂。兩關快照版本沿用 3（碼頭）與 6（蓋房子）。[遊戲配樂表](../mission-music.md)

- `npm run check` 通過 843 項 Node 測試、語音資產檢查、型別檢查及正式建置。新樂譜測試核對鋼琴、弦樂的音高與應答拍點，以及碼頭敲擊的落點與強弱。正式版預快取列入十六份 MIDI，共 22,461 bytes。
- 內建瀏覽器從選關卡片進入兩關，在關內操作前確認開場曲。以開發入口驗證兩個運送方向從抵達自然進入完成並轉曲，另驗證完成後重玩及重載。蓋房子從進車、下車到入住完成，曲名依序為《夢幻曲》、《卡農》、《卡農》，完成重載與重玩亦符合階段。瀏覽器核對排播狀態，實機揚聲器聽感留待試玩。
- 既有蓋房子與碼頭 Playwright 案例加入換曲斷言供 CI 執行，本機完成語法檢查。

## 2026-12-04 通車與末班車的三首莫札特配樂

基準 `ed777f2` 加本機工作樹。修路（快照 v1）進入 traffic 即切換《土耳其進行曲》。轉運站（v4）在最後一班接送車進入 coach-departure 時切換《小星星變奏曲》，涵蓋遊覽車與校車壓軸的配置。列車轉乘（v1）在前三班已離站、第四班正式進入 departure 時切換《費加洛婚禮》序曲。三關沿用既有 E04 播放器、手勢解鎖與音量設定，依現有存檔進度選曲，完成階段延續同一首。[標記時機、曲長與樂譜來源](../mission-music.md)

- 內建瀏覽器從開發入口開始，實際完成壓路機回程、拖出遊覽車與末班校車、拖出第三與第四班列車。道路在通車時換曲，兩種末班接送車配置均於正式離站時換曲，第三班列車仍播放《讓路！》。三關各核對完成畫面的排播曲名、重載並解鎖後的完成曲，以及重玩後的開場曲。
- `npm run check` 通過 844 項 Node 測試、語音資產檢查、型別檢查與正式建置。樂譜測試核對《小星星》主題與第一變奏、《土耳其進行曲》大調疊句、《費加洛婚禮》弱奏轉齊奏與短版時長。正式快取列入 19 份 MIDI，共 26,403 bytes。
- 修路、乘客與列車的既有 Playwright CI 案例增加換曲斷言，本機完成語法檢查。這輪瀏覽器驗證的是演奏曲目與切換時機，未做裝置揚聲器音量測試。

## 2026-12-04 交通救援與山路搶通的通車配樂

基準 `ed777f2` 加本次暫存的配樂變更。兩關沿用 v3 任務快照與 E04 的播放器、預載及手勢解鎖。交通救援維持《軍隊進行曲》到救護車離場，開始收錐開放道路時切換〈歡慶〉。山路維持《晨景》到清掃車離場，開放道路時切換〈牧人之歌〉。通車到完成沿用同一首，重載根據任務階段選曲。[曲長、編曲與樂譜來源](../mission-music.md)

- 內建瀏覽器從開發入口觀察救護車與清掃車離場，由各關正常動畫進入通車、完成階段。兩關均確認排播曲名在通車時切換，完成畫面重載後再次解鎖能播放完成曲，重玩恢復開場曲。未進行實機揚聲器試聽。
- 從 Git 暫存區匯出本次提交內容，使用專案鎖定的本機依賴執行 `npm run check`。語音資產檢查、847 項 Node 測試、TypeScript 與正式建置通過；核對 service worker 預快取涵蓋全部 21 份 MIDI，共 29,891 bytes。交通與山路的既有 Playwright CI 案例新增通車曲目斷言，本機完成語法檢查。

## 2026-12-04 選關與十關的混合配樂音源

基準 `2125bf1`。E04 播放器新增 scope 內按需建立的合成 worker 與樂句快取。鋼琴用自製模型，弦樂與圓號讀取同一份精簡 SF3。離場終止 worker，已釋放的工作收到回覆也不能開聲。樂句算不出來時沿用簡易音色，手勢可重試。[音源與播放方式](../mission-music.md#音源播放與離線)

- 正式建置的內建瀏覽器驗證涵蓋靜音與總音效開關。停止本機預覽伺服器後，重載選關並依次進入十關，確認每首開場曲與各自的音源。在開發入口觀察消防離場動畫從《威廉・泰爾》換到《快樂頌》，以及家人搬進新家從《夢幻曲》換到《卡農》。
- 對本次提交檔案執行 `npm run check`，通過語音資產檢查、853 項 Node 測試、型別檢查與正式建置。核對預快取內的 21 份 MIDI、SF3、worker 與管弦合成程式。以實際音源合成 70 個樂句、1,644 個鋼琴與管弦音符，均有有限非零輸出。《小狗圓舞曲》首句 67 個琴音及《夢幻曲》首句 43 個琴音的 PCM 與選定試聽版逐一相同。
- 本機核對 Web Audio 排程、音色與離線載入。實體裝置揚聲器聽感留待試玩，Playwright 離線案例更新供 CI 使用。

## 2026-12-05 選關試聽與警察查獲換曲

基準 `0312cac`，專案 0.1.0。選關播放器借用既有 E04 音訊、樂句 worker 與 80 ms 排程。試聽模式依音訊時鐘定位或暫停，換曲釋放上一首的試聽緩衝和待處理結果，關閉面板恢復標題曲，離場由原導航 scope 清理。警察 v3 依既有查驗索引和動畫時鐘選曲，從通緝資料比對相符到兩人上車循環《大黃蜂的飛行》。樂譜有 64 小節，每輪約 55 秒。[配樂與操作](../mission-music.md)

- 由暫存區匯出本次程式與資產，`npm run check` 通過語音資產檢查、859 項 Node 測試、型別檢查及正式建置。測試涵蓋試聽定位、暫停、靜音／背景、中斷、清單順序、曲長及警察讀檔選曲。
- 內建瀏覽器開啟全部 21 首，確認以 worker 演奏；檢查桌面與 390 × 844 手機版、隨機與循環按鈕、關閉還原及十關進場主題。警察開發入口實際觀察第三輛車查驗到資料相符、接人階段重載，以及上車時換回巡邏曲。
- 停止正式預覽服務，重新載入後播放 55 秒版、將進度移至末尾接《鐵砧合唱》，並從選關離線進入警察關。更新的 Playwright 案例留給 CI，本機未執行該套件。

## 2026-12-05 山路通車小巴配色（存檔 v4）

山路 E05／E06 將小巴車色索引存入本局配置與上一局摘要。首次從轉運站四種公車車色中抽選，重玩排除上一色。重新整理以完整 v4 存檔接續車色與施工進度，版本 1～3 或配色缺漏、越界時開新局。

- 逐色驗證四種起始色與全部十二種重玩組合，並驗證通車中途讀檔保色、Schema 與 domain 拒絕無效配色。
- 內建瀏覽器實測從選關進入、關內重新開始、回選關再進入、同局重載，以及通車演出的「再玩一次」。完整通關的 Playwright 案例已補車色斷言，留給 CI 執行。

## 2026-12-05　碼頭客船送別的完成時點

碼頭 v3 沿用 `arrival.elapsed` 記錄收貨和客船的進度。乘客開始揮手時立即寫入過關徽章與目前進度，之後可以直接離場或重玩。停留到第二句結束才進入 `complete`。兩個階段共用原有的 700 ms 自動存檔及關卡時鐘。

規則測試涵蓋兩條路線的過關門檻、100% 進度、揮手中續玩和演出結束。內建瀏覽器從 v3 離港存檔進場，驗證裝船線揮手中重載及重玩、手機鏡射卸船線提前回選關後保留徽章，以及自然離場後重載完成畫面。CI 的全流程碼頭案例已更新，本次本機執行的是尾段互動。

## 2026-12-05　乘客轉運站末班車送別的完成時點

轉運站 v4 沿用末班離站與慶祝階段的 `elapsed`。從最後一班車開始自動離站算起，第 4.5 秒寫入徽章與進度，開放重玩、回選關。站務員返回候車亭的時間同樣由存檔還原，約第 9.23 秒進入完成畫面。演出與前一階段共用關卡時鐘，背景暫停及離場取消由原關卡 scope 負責。

規則測試檢查兩種末班車的門檻、當前版本讀檔與走位，取景測試檢查兩配置的離站、揮手及返回候車亭。內建瀏覽器實測遊覽車提前重玩、手機校車送別中重載、回選關保留徽章，以及停留到完成畫面。全流程瀏覽器案例新增提早開放按鈕的斷言，留給 CI 執行。

## 2026-12-06　列車轉乘翻牌的過關與配樂時點

列車 v1 的第四次自動離站、慶祝與完成沿用本局出車順序及階段時鐘。離站第 6 秒立即寫入徽章與當前進度，700 ms 自動存檔、離場清理及指標取消仍由原 connection 擁有。前景經過時間推動末班離站和翻牌，背景暫停。E04 播放器可接收這段演出的秒數；啟用聲音、續玩或樂句延遲時從相符位置進入。其餘關卡仍按原有樂句排程。

規則測試核對六組列車配置與獨立選車、6 秒門檻、時鐘跨階段與 v1 續玩。直接解碼發布的 MIDI 核對四個翻牌拍點與收尾和弦，音訊測試涵蓋延遲起奏、解除靜音及完成後循環。內建瀏覽器從末班車進場實測桌面提前重玩、直向手機翻牌中重載與提前回選關保留徽章，以及第二種順序的自然收尾。Playwright 全流程案例新增實際選車順序及提前出現按鈕的斷言，供 CI 執行。

定案版本以同一個前景時鐘驅動兩台工作列車。前排維修車與後排貨運列車依序從對角進場。第 6 秒即時存檔與授予徽章，第 11.76 秒貨車配合序曲收尾和弦停妥。左右配置、手機與桌面的取景及完成操作見[列車轉乘](../rail-transfer.md#固定視角場地與四邊取景)。

## 2026-12-06　修馬路通車試玩版的配樂與提前離場

基準 `d6ecefd`。沿用修路 v1 快照的 `traffic.elapsed` 和 800 ms 自動存檔。前景通車時間同時傳給配樂播放器。第 4.8 秒由原 session 寫入徽章與快照，重載可接續小卡車當時的位置。車尾在第二句結束時出框，隨後進入 `complete`。暫停、離場與音訊資源由原 connection 管理。

工作區 `npm run check` 通過 867 項測試、型別檢查與正式建置。測試直接解碼發布的 MIDI 並驗證 v1 中途快照與七種畫布、左右兩側的車尾位置。內建瀏覽器從壓路機收工接入，核對桌面、直向及矮橫向手機、提早回選關保存徽章與演出中重載後重玩。正式全流程的 Playwright 斷言已更新，供 CI 執行。

## 2026-12-06　交通救援通車後的計程車接送試玩版

基準 `aefb98d`。沿用交通救援 v3 快照與原 connection 的 800 ms 存檔。以 `reopen.elapsed` 驅動計程車、居民與〈歡慶〉。第 9.2 秒完成工作時由 session 寫入徽章與快照，繼續觀看可在第二句結束時看到車尾離場。擴充通車階段的快照時間上限，以便在上車、關門及離場途中續玩。

工作區 `npm run check` 通過 869 項測試、型別檢查與正式建置。測試核對發布的 MIDI、可提前離場的門檻、v3 讀回、六種畫布的左右進出場及後座乘員位置。內建瀏覽器從救護車離場接入，在 1280 × 720 桌面、390 × 844 直向與 740 × 360 橫向手機檢視接送，另核對中途重載、提前重玩切回《軍隊進行曲》、回選關顯示完成徽章。完整拖吊與接送的 Playwright 斷言已更新，供 CI 執行。

## 2026-12-12 第十一關農場收穫

基準 `3c8ee5f` 加本機變更，Effect 4.0.5。新增 [farm-harvest](../../src/missions/farm-harvest/startup.ts) 六階段啟動、版本 1 Schema、同步記憶體優先保存、獨立開發／正式 key、上一局配置與 700 ms 受監督存檔。沿用 E01～E09。場景額外持有水稻與稻草的實例緩衝區。任務音效 Layer 擁有短音效，connection 持有旁白、配樂、指標和最後保存。轉場與重載按相同工作進度重建車輛、貨物及曲目。

- 登記共用 lifecycle、persistence、services、有效部分夾運／版本 0／矛盾完成 fixture、四個手動頁及瀏覽器入口。Node 共 923 項通過。正式建置 `index-Dwe0fkmR.js`、預快取 259 項 5311.53 KiB，仍有大型 chunk 提示。`npm run check` 在 `voice:check` 因農場缺 15 句停止，測試和建置分別執行，未放寬檢查。
- Codex 內建瀏覽器開發模式下的 storage 頁恢復 `carry` 0.4 並清除舊拖曳，pagehide 同步寫入一次。正式模式矛盾完成檔回到選排。startup 注入場景取得失敗，追蹤停在 scene，一次任務失敗，沒有未處理錯誤。runtime 注入下一幀排程失敗後畫布歸零，沒有未處理錯誤。
- autosave 開發模式各觀察 2.6 秒，前景寫入 3 次，模擬隱藏期間 0 次，visibilitychange 同步寫入 1 次。預覽停服後十一關各進入一次並返回選關，獨立畫布均只有一個。農場離線全程、重載與兩首配樂見[驗收紀錄](../farm-harvest-proposal.md#實作及驗收紀錄)。
- 僅列實跑案例，未遍歷故障頁所有組合，未在本機啟動 Playwright。完整旁白、實機觸控與幼兒操作仍待驗。

## 2026-12-12 第十二關海上捕魚

- 基準 `164b2eb` 加本次工作區，Effect **4.0.5**。新增 [sea-fishing](../sea-fishing.md) 的 E01–E09 整合。沿用六階段啟動、分段清理、共用音訊與可注入服務。前景每 700 ms 自動保存，v1 恢復時取消未提交的手指與停留，保留工具、船位、漁獲和自動交接。既有共用契約、PWA 與排程策略未改。
- 已登記 lifecycle、persistence、services、narration，另有部分拖網／v0／矛盾完成 fixtures、四個手動頁與瀏覽器 CI 入口。最終 `npm run check` 通過 973 項 Node 測試、TypeScript 和 Vite 建置，PWA 預快取 270 項。語音一般模式核對 12 關共 161 筆，嚴格模式仍列出農場 15 句和海上捕魚 19 句待補。
- 內建瀏覽器開發版驗證部分航程續玩、完成與重玩、切關及共用模型。E07／E08 頁以 `stage=tow` 的 v1 fixture 得到一次啟動成功，注入下一幀排程失敗後得到一次 Mission failed、零未處理錯誤，任務圖像移除。正式預覽離線確認新關載入、已錄短句和配樂。未逐一執行其餘手動故障、舊快取升級、兩種存檔模式 HMR 矩陣、Playwright、實機觸控或幼兒試玩。

## 2026-12-13 海上捕魚完成演出續玩

- 基準 `01bdcd0`，Effect **4.0.5**。[熱鬧的漁港](../sea-fishing.md#熱鬧的漁港)擴充 E06 完成階段的合法時間。完整 v1 沿用非負的 `elapsed`，由 domain 限制在卸貨後 0 至約 28.09 秒。使用原本的前景 frame 和 700 ms 保存，卸妥即寫徽章，重載不會重複卸籃。現有場景 Scope 回收模型，配樂由原播放器依演出秒數續接，無額外排程或遷移。
- 暫存區程式獨立執行 `npm run check`，1,008 項通過，包含完成中途及終點的 persistence 往返。內建瀏覽器以正式預覽完成四船並驗證演出續玩、重玩和徽章。最後橫向圖示位置另經建置與開發版複查。未執行 Playwright、實機驗證或已安裝 PWA 升級，詳見[關卡驗證](../sea-fishing.md#驗證範圍)。

## 2026-12-15 十二關共用離線準備與補檔

- 基準 `8cd139c`，專案 0.1.0、Effect 4.0.5、vite-plugin-pwa 1.3.0、Workbox 7.4.1。未提交的 E09 調整涵蓋 [註冊與狀態](../../src/app/pwa.ts)、[選關訂閱](../../src/app/menu.ts)、[正式 worker](../../src/sw.ts) 與建置、驗證入口。註冊成功後仍可能安裝失敗，故改為等控制本頁的 worker 核對完整清單。全站 Fiber 負責有界重試與取消，離開選關只取消訂閱。關卡生命週期、存檔與相機未改。
- 本機工作樹含既有語音測試及文件變更。`npm run check` 通過，1,011 項 Node 測試、161 個已發布語音核對及正式建置成功，270 項預快取共 5,379.01 KiB。農場 15 句、捕魚 19 句仍待錄。用 `node --check` 核對兩個 PWA 瀏覽器測試檔，未在本機執行 Playwright。
- 內建瀏覽器的 [PWA 故障頁](../../tests/manual/effect-pwa.html) 實測第三次成功、三次耗盡只警告一次、SecurityError 一次、pagehide 取消等待 load 及晚到拒絕，未處理拒絕均為零。正式預覽模擬首頁 308 與捕魚語音三次誤回 HTML，手動重試成功。停止來源後，從選關首次進入十二關、重載、返回、關閉後重開成功。前十一關重播與捕魚靠泊語音均觀察到 playing，十二關配樂使用 worker，播放器可換曲，捕魚拋竿階段重載保留。1280×720、390×844、320×568、844×390 無橫向溢出，完整卡片依序 12、8、6、8 張。
- 同來源由原建置升級，列車轉乘仍開啟時新版等待。立即重開可能仍沿用舊版，所有分頁關閉並完成接管後只剩當版 270 項。移除一個本機測試語音快取後重開，僅補一個語音檔。再次停止來源，Range 讀取回傳 206 與 OggS，最終建置 `index-DUmrlUlX.js` 從帶參數的入口重驗十二關進入、重載及返回。未逐關完整通關、驗證實機 iPad／Safari、喇叭聽感或部署新版。補驗入口見 [PWA 驗證指南](../effect-verification.md#pwa-註冊)。

## 2026-12-16 蓋房子完工演出與續玩

- 基準 `2cfdf18`，Effect **4.0.5**。[蓋房子完工演出](../mission-design.md#蓋房子完工演出)調整 E05／E06。吊車及平板車離場即記錄徽章並保存完成狀態。v7 移除施工交接空檔和獨立入住階段，使用 `complete.elapsed` 還原前 5 秒庭院施工及後 10 秒入住，第 15 秒保存終點。僅接受完整當前版本，徽章獨立保存。沿用既有場景及音訊 Scope、取消流程、前景 frame 與 800 ms 自動保存。
- 隔離暫存區程式後執行 `npm run check`，1,012 項 Node 測試、161 筆已發布語音核對、型別檢查及正式建置通過，PWA 預快取 270 項。涵蓋舊版與矛盾快照拒絕、過關存檔、演出中斷與續播、終點存檔及徽章只發一次。house 和 development 瀏覽器案例僅核對語法。內建瀏覽器開啟本機預覽逾時，未實測瀏覽器重載、HMR 或觸控，未在本機執行 Playwright。

## 2026-12-25 十二關動作與材質音效

- 基準 `ab1df70`，專案 0.1.0、Effect **4.0.5**。本次 [E04](../effect-usage.md#音效) 整合讓十二關的 audio Layer 管理短音請求、解碼與播放節點。connection 共用可見性、旁白狀態及既有解鎖流程。離場中止讀檔，晚到的解碼不播放，節點獨立釋放後關閉 context。沿用消防水聲的部分初始化回滾。未改存檔、排程、遊戲規則或相機。逐關觸發對照見[設計準則](../mission-design.md#動作與材質音效)。
- 在含既有捕魚旁白修改的工作樹執行 `npm run check`。1,029 項 Node 測試通過，含 6 項[短音資源測試](../../src/runtime/audio.test.ts)及 14 項[關卡事件測試](../../src/missions/sounds.test.ts)。型別檢查、185 筆已發布語音核對及正式建置通過，捕魚另有 10 句旁白待補。15 個 WAV 共 378,024 位元組，逐檔比對建置前後內容相同且列入 `sw.js`。正式入口 `index-GyV6y-0w.js`，預快取 309 項共 6,088.32 KiB。
- Codex 內建瀏覽器 1280×720 使用[手動故障頁](../../tests/manual/effect-runtime.html)逐關進出。十二關共觀察到 55 次短音解碼，進關單一 canvas，離場歸零。抽驗修路挖料與落斗、蓋房子靜音和吊裝、消防接水帶、交通碰撞、列車半開門重載後全開與自動關門、農場三次落穀、捕魚入水與收竿入籃。解鎖同步失敗與非同步拒絕可重試，消防節點部分失敗後沿用原 context 重建，關閉故障有診斷且可離場。未見未處理拒絕或 Mission failed。修路翻斗與水泥澆灌的落點之後以 Node 補驗。
- 正式預覽顯示「全關可離線玩」後停止來源，重載選單，首次開啟十二關並返回。瀏覽器資源清單觀察到全部 15 個短音，蓋房子實拖砂石車進入澆灌，console 無警告或錯誤。PWA 瀏覽器案例及預覽輔助程式以 `node --check` 核對。已試聽短音素材，瀏覽器以節點啟動和畫面核對，未驗實機混音、幼兒試玩、逐關完整通關或 PWA 升版，未在本機執行 Playwright。

## 2026-12-25 動作音效改用 Ogg Opus

- 基準 `ab1df70` 加同一工作樹的首批音效與既有旁白修改，專案 0.1.0、Effect **4.0.5**。[E04 短音](../mission-design.md#動作與材質音效)改讀 64 kbps VBR 的 Ogg Opus，WAV 留在 `sfx-masters/`。清潔隊增加空瓶和鋁罐兩個落點聲，捕魚增加第二次浮標下沉聲。沿用既有音訊所有權、取消、解鎖、失敗降級及 E09 預快取。沒有新增計時器或修改存檔、取景、動線。
- [共用轉檔工具](../../scripts/opus.mjs)以本機 FFmpeg / libopus 在記憶體逐檔重新編碼核對。185 個既有 32 kbps 旁白與原發布雜湊一致，捕魚仍有 10 句旁白待補。18 個 64 kbps 短音與正式資產逐一相同。已解碼試聽，長度與剪輯後母檔一致。首批 15 個由 378,024 位元組縮至 77,886 位元組。加入 3 個短音後共 92,142 位元組。正式建置只有 Ogg 發布檔，沒有 WAV。
- `npm run check` 通過 1,032 項 Node 測試、語音資產核對、型別檢查與正式建置。含 [18 個發布音效核對](../../scripts/sfx-assets.test.mjs)、[十二關事件](../../src/missions/sounds.test.ts)和[載入與釋放](../../src/runtime/audio.test.ts)。正式版 `index-C4Cz_vkg.js` 預快取 312 項共 5,809.46 KiB。PWA 瀏覽器案例核對語法，未在本機執行 Playwright。
- Codex 內建瀏覽器 1280×720 實測十二關手動故障頁的正常解碼累計 58 次，離場 canvas 歸零，未見未處理拒絕或任務失敗。另以清潔隊 `cargo=3` 實拖空瓶和鋁罐，裝妥各一次。捕魚兩輪拋竿、咬餌、收線、入籃及首籃落架共九次。正式預覽關閉舊分頁後核對新版入口與全關離線就緒。停止來源後重載選單，逐一首次進入十二關並返回，資源清單包含全部 18 個短音，console 無警告或錯誤。未逐關完整通關，未驗實機 Safari、喇叭混音或幼兒試玩。

## 2026-12-25 選關頁套用 PWA 更新

- 專案 0.1.0、Effect **4.0.5**。基準 `bb5f7f1` 加本次 PWA 變更，獨立建置排除未提交的旁白工作。[E09 全站工作](../effect-usage.md#排程與全站工作)在啟動、回前景、恢復連線與 BFCache 返回檢查更新。舊版快取確認與新版待用狀態分開，背景失敗保留原遊戲。選關離場解除訂閱，pagehide 取消重載請求。十二關沿用既有導航與存檔。
- `npm run check` 核對 176 句旁白，1,065 項 Node 測試、型別與正式建置通過。預快取 336 項共 5,883.25 KiB。[更新測試](../../src/app/pwa-updates.test.ts)含首次安裝、同時檢查、下載失敗、重試、只重載一次、逾時及取消。以 `node --check` 核對 [PWA 瀏覽器套件](../../tests/e2e/pwa.spec.mjs)與預覽程式。
- Codex 內建瀏覽器在同一來源切換兩份正式建置，以頁面標題區分版本。首次安裝無提示，海上捕魚可繼續操作，回選關才出現「立即更新」。另一遊戲分頁存在時阻擋接管，核對 375、600、768 像素寬度的重試提示。關閉另一分頁並停止來源，按「重試更新」後標題換版並顯示「全關可離線玩」。逐一離線進入十二關、重載並返回選關，沒有觀察到 console 警告或錯誤。未逐關通關，未在本機執行 Playwright 或實機 iPad Safari 驗證。

## 2026-12-25 E04 共用短音的變速播放與重播間隔

- 專案 0.1.0、Effect **4.0.5**，基準 `2d45a9a` 加第九批動作音效。[短音播放器](../../src/runtime/audio.ts)允許同一素材依事件指定速率與增益。依上次播放的實際速率計算最早可重播時間，沿用 200 ms 和音長 80% 取大值。旁白降音量及恢復保留各事件的增益。共用解碼和間隔紀錄，沒有新增計時器、Fiber、存檔欄位或資源所有者。
- 以暫存區獨立副本執行 `npm run check`，1,081 項 Node 測試、型別檢查與正式建置通過。[短音測試](../../src/runtime/audio.test.ts)驗證變速和原速共用解碼、合併間隔與旁白音量。內建瀏覽器在 53429 開發服務逐一進出十二關，共 116 次解碼，離場均關閉關卡音訊環境並移除畫布。另驗清潔隊空桶滾回、靜音和部分進度重載，詳見[本批驗證](../mission-design.md#2026-12-25-機械歸位與作業收尾驗證)。未重跑故障矩陣、離線互動或實機混音驗收。

## 2026-12-25 E04 自然環境短音與旁白避讓

- 專案 0.1.0、Effect **4.0.5**，基準 `14e9c47` 加第三十批音效。六關用[共用短音播放器](../../src/runtime/audio.ts)依事件標示環境音。旁白載入、播放或已有短音時略過。旁白或動作聲開始時，正在播放的環境音淡出且不恢復。沿用關卡音訊資源、解碼、重播間隔與釋放機制，沒有新增計時器、Fiber 或存檔欄位。
- 暫存區獨立副本執行 `npm run check`，1,140 項 Node 測試、型別檢查及正式建置通過。核對 242 個發布短音的內容與預快取。[播放器測試](../../src/runtime/audio.test.ts)涵蓋避讓、淡出及靜音清理。內建瀏覽器進出十二關共十四次，離場音訊環境與畫布均清理，詳見[本批驗證](../mission-design.md#2026-12-25-自然環境短音驗證)。未重跑故障矩陣、離線互動或實機混音驗收。
