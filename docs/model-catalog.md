# Town Crew 建模清單

2026-12-13 更新，涵蓋十二個 Web 關卡的程序化 3D 模型、道具與場景物件。
[十二關模型更新與驗收](scene-model-review.md)記錄造型與基本結構。[第一階段光影、材質與主體大小](scene-lighting-review.md)記錄固定取景與材質。[第二階段車輛結構、建築與自然環境](scene-structure-review.md)列出十二關的結構與尺寸。[第三階段人物、機械與環境動態](scene-motion-review.md)記錄各關動作、取景和驗證結果。後方有日期的逐關盤點保留當時版本與來源。
Rust／Bevy 歷史版本不作為現行模型來源。模型由 Three.js 程式建立，沒有集中存放的外部模型檔。

**新增關卡或物件前，先查本清單，再搜尋原始碼。**
尚未抽成共用函式的物件也屬於既有模型；不少模型直接寫在各關卡的 `scene.ts` 中。
清單沒列出不代表不存在，必須連同場景程式一起確認。

## 新增或修改模型的流程

1. 把新玩法需要的車輛、人物、道具與場景物件逐項對照本清單，標出「沿用、既有變體、新增」。
2. 搜尋中英文名稱與程式識別字，範圍包含 `src/runtime/`、各關卡的 `vehicles.ts`、`scene.ts` 及圖示程式。
   例如查交通錐：`rg -n -i 'cone|traffic-cone|交通錐' src README.md PROJECT_PLAN.md docs`。
3. 閱讀既有模型的實作與使用位置，查看原關卡畫面，確認外形、配色、比例、朝向、活動零件和互動範圍。
   只讀關卡玩法說明或只查共用目錄，都不足以完成這一步。
4. 已有相同物件時沿用原實作。第二個關卡需要它時，可抽出純渲染的共用建構函式，保留既有外觀；
   關卡狀態、操作流程與存檔規則仍留在各關卡。不要另畫一個近似版本代替沿用。
5. 若玩法確實需要模型變體，記錄具體差異，例如警車的警示燈、事故車的損傷和可變車色。
   「已存在但未共用」與「不存在」要分開記錄，避免把同類物件誤列為全新資產。
6. 新增、搬移或修改模型時，同步更新本清單的來源、使用關卡與共用狀態。
   抽取共用模型後，對照原關卡與新關卡畫面；涉及活動零件或操作範圍時，再跑相關瀏覽器流程。

## 已共用的模型與基礎

| 模型 | 來源／入口 | 使用位置 | 保留特徵與注意事項 |
| --- | --- | --- | --- |
| 交通錐 | [traffic-cone.ts](../src/runtime/traffic-cone.ts) · `createTrafficCone` | 修馬路、交通救援 | 原修馬路模型；方形底座、漸縮中空錐身、開口頂緣、深色內壁與白色反光環。兩關直接呼叫同一函式，維持原尺寸與配色。交通關卡落點放在事故區內側，使用真實模型邊界驗證救護車、開啟的後門與清掃車淨空。 |
| 救援車底盤與駕駛室 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `chassis` | 消防車、雲梯車、救護車、拖吊車、清掃車、垃圾車、廚餘車 | 固定輪拱、踏板、四輪、車窗、後視鏡、警示燈、位移帶動的車輪；上裝由各車型建立。不能因此視為所有工程車底盤都已統一。 |
| 救護車 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `createAmbulance` | 消防救援、交通救援 | 奶油白車身、綠色條紋、可開合後門與中空後艙，擔架可實際進入。 |
| 擔架 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `createStretcher` | 消防救援、交通救援 | 有輪底架、床墊、枕頭、護欄與乘員／毯子顯示狀態。 |
| 居民與制服人物 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `createPerson`、`createOfficer` | 消防救援、交通救援、警察隊、碼頭搬貨、山路搶通、乘客轉運站、清潔隊、列車轉乘、海上捕魚 | 與住戶共用頭部與眨眼表情，帽子跟隨頭部轉動。`step` 讓雙腿繞髖部前後擺動。警員制服由共用函式設定，救護員由交通場景設定。 |
| 公車與山區小巴 | [passenger-bus.ts](../src/runtime/passenger-bus.ts) · `createBus` | 乘客轉運站、山路搶通 | 保留前門與行李艙開口，新增側面散熱格柵、輪拱及非校車的車頂空調。山路沿用平頭公車的客艙、車窗、座位及轉動車輪，採短車身比例，從轉運站公車的四種車色按局抽選。兩位乘客沿用 [resident.ts](../src/runtime/resident.ts)，在側窗內向施工人員揮手。轉運站保留原匯出入口。 |
| 天然大石頭 | [rocks.ts](../src/runtime/rocks.ts) · `createBoulder` | 山路搶通／共用模型庫 | 原修馬路的十二面體大石頭；保留半徑 0.57、預設灰褐色材質及旋轉變體。山路場景另以三種深棕灰與長寬差異區分路面落石。可傳入 0.38 產生原小石頭尺寸。現在市區修路不再擺放天然巨石，模型仍可直接匯入。 |
| 破損瀝青路面塊 | [rocks.ts](../src/runtime/rocks.ts) · `createAsphaltChunk` | 修馬路的待挖區、挖斗及清運車載料 | 新增扁平不規則路面塊，深灰瀝青表面、淺灰碎料斷面與裂紋；與天然石頭是不同模型，不覆蓋原模型。 |
| 修路傾卸車 | [dump-truck.ts](../src/runtime/dump-truck.ts) · `createDumpTruck` | 修馬路的運料車與清運車、山路清運車、農場稻穀貨車 | 斗緣保留窄倒角平板，強化側肋底座、水平內肋與底盤踏板，保留四輪、後鉸鏈車斗、車斗前端抓取點與原運料車配色。清運變體採綠色車頭、棕色空斗；修馬路加入舊路面載料並設為 0.72 倍，山路採整車原尺寸，農場加尾板。 |
| 工程底盤、材料平板車與吊車 | [construction-models.ts](../src/runtime/construction-models.ts) · `createConstructionChassis`、`createFlatbed`、`createCrane` | 修馬路、蓋房子、碼頭搬貨、清潔隊、農場 | 工程車的車頭、輪拱與玻璃分組，保留可換色車身、六輪平板車、四輪吊車、支撐腳及吊索。`createFlatbed` 預設保留原三層材料面板；碼頭傳入 `false`，改由關卡顯示棧板貨箱。 |
| 發光停靠框 | [parking.ts](../src/runtime/parking.ts) · `createParkingBay`、`createParkingMarker` | [十個手動停靠關卡](../PROJECT_PLAN.md#停靠提示實作順序) | 矩形車格與凸多邊形泊位共用同一套材質。暖黃虛線、對準後的薄荷綠實線和停妥淡出都由既有場景時鐘控制。 |
| 基本形體、車輪與材質 | [geometry.ts](../src/runtime/geometry.ts) · `createShapes` | 十二關 | `box`、`panel`、`cylinder`、`oval`、固定輪拱 `fender`、`wheel`、`material`、底盤接觸陰影 `contact` 與透明 `hitbox`。`fuse` 保留不透明零件的顏色、玻璃明暗與群組支點。活動、換色及命中部件分開。 |
| 街區建築與植栽 | [town-scenery.ts](../src/runtime/town-scenery.ts) · `createTownHouse`、`createTownTree`、`createStreetLamp` | 十二關共用其中的適用變體 | 住宅為預設款，市區有條紋棚店面與路燈，碼頭有捲門倉庫，農場有紅穀倉。樹種包括闊葉、山林針葉和海島棕櫚。各棟或各株合為單一網格。 |
| 鐘樓站房 | [town-scenery.ts](../src/runtime/town-scenery.ts) · `createStation` | 乘客轉運站、列車轉乘 | 依各場地的長寬高調整站體和鐘面，月台雨棚由各關配置，留出車門與步行區。 |
| 沿岸船殼與甲板 | [boats.ts](../src/runtime/boats.ts) · `createCoastalBoat` | 碼頭搬貨、海上捕魚 | 弧形船首與收角船尾、舷側護欄、纜繩、繫繩輪胎及水線。船殼可單獨換色，停靠框沿用 `cargoBoatOutline` 五邊形。 |
| 日光與地表 | [daylight.ts](../src/runtime/daylight.ts) · `addDaylight`、`addGround` | 十二關共用光源，捕魚另設透明水面 | 保留各關的日照方向和投影範圍。地表用頂點色區分作業區與遠景，碼頭分岸邊和水面。 |

小貓與小狗也已放入共用 [pets.ts](../src/runtime/pets.ts)，外觀與使用比例見下方人物／道具表。

## 車輛

| 車輛 | 來源／搜尋入口 | 使用關卡 | 目前狀態與特色 |
| --- | --- | --- | --- |
| 小型四輪鏟裝機 | [skid-loader.ts](../src/runtime/skid-loader.ts) · `createLoader` | 山路搶通 | 2026-10-17 新增短車身、四顆粗胎、深色護框駕駛室、雙側固定長度升降臂、液壓桿與開口翻斗；沿用基本形體、車輪及材質助手。兩趟低位鏟土、低位搬運；先在車尾停妥，另一次向上拖曳抬臂，才自動前進翻斗倒料。 |
| 挖土機 | [excavator-model.ts](../src/runtime/excavator-model.ts) · `createExcavatorModel` | 修馬路、山路搶通 | 履帶導輪、車艙頂蓋、側通風口與液壓套筒分層。保留機臂長度、挖斗與支點。`excavator-arm.ts` 提供純幾何規則。原 `createExcavatorVisual` 保留路面塊、提示與修路渲染入口。 |
| 運料車／清運車 | [dump-truck.ts](../src/runtime/dump-truck.ts) · `createDumpTruck` | 修馬路、山路搶通 | 共用原修路傾卸車的整車結構；兩種配色區分送入新料與載走舊料。載貨狀態與出料粒子仍由關卡控制。 |
| 壓路機 | [road-repair/vehicles.ts](../src/missions/road-repair/vehicles.ts) · `createRollerVisual` | 修馬路 | 關卡內模型；車身及隨位移轉動的滾筒。 |
| 通行小客車 | [road-repair/vehicles.ts](../src/missions/road-repair/vehicles.ts) · `createCarVisual` | 修馬路 | 關卡內模型；完工後通行。與交通救援的小客車目前是不同實作。 |
| 通車載貨小卡車 | [road-repair/vehicles.ts](../src/missions/road-repair/vehicles.ts) · `createDeliveryTruck` | 修馬路 | 短軸四輪工程底盤搭配淺貨台與兩箱棧板貨物。小客車通過後，小卡車沿對向車道駛過新路。 |
| 砂石車 | [house-build/vehicles.ts](../src/missions/house-build/vehicles.ts) · `createDump` | 蓋房子 | 沿用工程底盤，保留蓋房專用的翻斗支點與載料。斗口沿用修路車斗的平面寬度和倒角比例。 |
| 水泥車 | [house-build/vehicles.ts](../src/missions/house-build/vehicles.ts) · `createMixer` | 蓋房子 | 旋轉攪拌筒與螺旋條紋；出料槽及水泥流在該關 `scene.ts`。 |
| 材料平板車 | [construction-models.ts](../src/runtime/construction-models.ts) · `createFlatbed`；蓋房子保留匯出入口 | 蓋房子、碼頭搬貨、清潔隊、警察隊 | 原六輪材料運送車與三層貨物顯示；碼頭與警察沿用整車與空平板變體，載入兩個棧板貨箱。與交通救援可傾斜拖吊平板車用途及實作不同。 |
| 吊車 | [construction-models.ts](../src/runtime/construction-models.ts) · `createCrane`，蓋房子保留匯出入口 | 蓋房子、碼頭搬貨 | 伸縮吊臂、橙色臂端、可伸長的吊索、黃色滑輪、深色 J 形鉤與收放支撐腳。共用 `grip` 投影中心與直徑 144 CSS px 抓取區，吊索、臂端或懸吊物也能起拖。按下時滑輪與鉤身放大 15%，吊索隨拖動收放，懸吊物維持原尺寸。 |
| 消防車 | [fire-rescue/vehicles.ts](../src/missions/fire-rescue/vehicles.ts) · `createEngine` | 消防救援 | 共用救援底盤，上裝含器材艙、水管捲盤及可瞄準水砲。 |
| 雲梯車 | [fire-rescue/vehicles.ts](../src/missions/fire-rescue/vehicles.ts) · `createLadder` | 消防救援 | 共用救援底盤；梯架、工作籃、噴嘴、支撐腳與工作籃互動範圍。 |
| 救護車 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `createAmbulance` | 消防救援、交通救援 | 已共用，詳見上表。 |
| 事故／通行／家庭小客車 | [car.ts](../src/runtime/car.ts) · `createCar` | 交通救援、警察隊、蓋房子、山路搶通 | 共用可變車色、雙黃燈、車輪轉動和輪拱。事故車沿用損傷狀態，顯示同色翹起的引擎蓋和偏斜的保險桿。蓋房子與警察臨檢受檢車使用 `openingDoors` 選項，增加中空乘坐艙、透明車窗及四片可開合車門；蓋房子比例為 0.82。預設交通車／巡邏警車外觀保留。尚未與修路小客車整合。 |
| 警車 | [car.ts](../src/runtime/car.ts) · `createCar(shapes, true)` | 交通救援、警察隊 | 原交通小客車變體，保留警示燈、藍色車身條紋與徽章。 |
| 平板拖吊車 | [tow-truck.ts](../src/runtime/tow-truck.ts) · `createTowTruck`；交通保留匯出入口 | 交通救援、警察隊 | 共用救援底盤；保留原可傾斜平板、斜板、絞盤與固定帶。左右進場共用同一模型並旋轉朝向；掛鉤、鋼索在場景內，交通裝載位置與角度見 `domain/towing.ts`；警察以相同原平板幾何推導輪胎接地及裝載姿態。 |
| 吊掛拖吊車 | [traffic-rescue/vehicles.ts](../src/missions/traffic-rescue/vehicles.ts) · `createWheelLiftTruck`、`createWheelYoke` | 交通救援 | 沿用救援底盤與平板拖吊車配色；新增低器材車體、後吊臂、液壓桿、吊索與托輪架。托起前輪，後輪接地；不是蓋房子吊車的整車複製。 |
| 道路清掃車 | [sweeper.ts](../src/runtime/sweeper.ts) · `createSweeper`；交通保留重新匯出 | 交通救援、山路搶通、清潔隊 | 共用救援底盤；集塵箱、進氣格柵、兩個旋轉圓刷及底部吸入口。 |

## 人物、道具與場景內物件

下列「場景內」項目已經存在，即使沒有可直接匯入的 `create…` 函式，也應先閱讀並評估沿用。

| 物件 | 來源／搜尋入口 | 使用關卡 | 目前狀態 |
| --- | --- | --- | --- |
| 居民、消防員、警員、救護員 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `createPerson`；制服變體見 [traffic-rescue/scene.ts](../src/missions/traffic-rescue/scene.ts) | 消防救援、交通救援、警察隊 | 人物基礎已共用，警員變體已抽為 `createOfficer`，保留原制服配色；其餘制服由場景設定。 |
| 蓋房子住戶與小孩 | [resident.ts](../src/runtime/resident.ts) · `createResident`；[house-build/residents.ts](../src/missions/house-build/residents.ts) 保留家庭組合與動畫 | 蓋房子、山路搶通、乘客轉運站、清潔隊、列車轉乘、農場、海上捕魚 | `addHead` 共用髮形、臉部與表情，`look` 控制轉頭、眨眼及笑容。`shirt` 用於換色，雙臂和鞋腿有各自的活動支點。山路乘客與農夫直接使用共用手臂。 |
| 小貓 | [pets.ts](../src/runtime/pets.ts) · `createCat` | 消防救援、蓋房子、農場、海上捕魚 | 四足站姿、尖耳、淡色胸口與腳掌、背紋、翹尾。轉頭、眨眼、動耳與擺尾外，`react` 可依移動距離交替踏步，進吊籃時坐下抬頭。消防沿用原匯出入口，採 0.91 倍，蓋房子 0.71 倍，農場 1.1 倍，海上捕魚 1.37 倍。見[小貓比例與取景](scene-motion-review.md#小貓比例與取景)。 |
| 小狗 | [pets.ts](../src/runtime/pets.ts) · `createDog` | 蓋房子、農場 | 蜜糖色短毛、垂耳、短口鼻、奶油色腳掌和尾尖、青綠色項圈與金色吊牌。與小貓共用對角踏步，步幅較長，垂耳隨步伐輕晃。蓋房子採 0.82 倍，農場採 1.22 倍。見[小狗比例與取景](scene-motion-review.md#小狗比例與取景)。 |
| 交通錐 | [traffic-cone.ts](../src/runtime/traffic-cone.ts) · `createTrafficCone` | 修馬路、交通救援、山路搶通 | 已共用；原本直接寫在修路場景，第四關開發時抽出。 |
| 可移動路障 | [road-barrier.ts](../src/runtime/road-barrier.ts) · `createRoadBarrier` | 修馬路、山路搶通 | 原修路路障抽為共用純模型，保留幾何、尺寸及配色；開閉／撤除仍由各關控制。 |
| 天然岩石／破損路面 | [rocks.ts](../src/runtime/rocks.ts) · `createBoulder`、`createAsphaltChunk` | 共用模型庫／修馬路 | 原天然石頭已獨立保留；市區第一關使用扁平路面塊，裝入清運車，不再堆在路旁。詳見共用模型表。 |
| 消防栓、水管接頭、水管 | [fire-rescue/scene.ts](../src/missions/fire-rescue/scene.ts) · `hydrant`、`connector`、`hose` | 消防救援 | 場景內模型；消防栓是真實接管目標，水管按曲線更新。 |
| 雲梯工作籃 | [fire-rescue/vehicles.ts](../src/missions/fire-rescue/vehicles.ts) · `createLadder` 的 `basket` | 消防救援 | 雲梯車組件，包含護欄、噴嘴與互動範圍。 |
| 擔架與乘員 | [emergency-models.ts](../src/runtime/emergency-models.ts) · `createStretcher` | 消防救援、交通救援 | 已共用；乘員顯示和空擔架由同一模型切換。 |
| 絞盤掛鉤與鋼索 | [traffic-rescue/scene.ts](../src/missions/traffic-rescue/scene.ts) · `hook`、`cable` | 交通救援 | 場景內可拖道具；掛鉤使用彎曲管狀幾何。 |
| 托輪架 | [traffic-rescue/vehicles.ts](../src/missions/traffic-rescue/vehicles.ts) · `createWheelYoke` | 交通救援 | 兩個輪胎托座與橫桿；可拖工具和車尾固定托架使用同一建構函式。前輪對齊托座，後輪接地的幾何規則在 [domain/towing.ts](../src/missions/traffic-rescue/domain/towing.ts)。 |
| 警員相機 | [traffic-rescue/scene.ts](../src/missions/traffic-rescue/scene.ts) · `cameraProp`、`flash` | 交通救援 | 場景內道具，掛在警員身上。 |
| 水泥出料槽及出口 | [house-build/scene.ts](../src/missions/house-build/scene.ts) · `chute`、`chuteTip` | 蓋房子 | 場景內可拖道具，與地面澆灌分區對準。 |
| 兩層樓組件 | [house-build/house-model.ts](../src/missions/house-build/house-model.ts) · `createHouseParts` | 蓋房子 | 沿用四組 L 形牆板、一塊樓板；屋頂有尖頂、單斜頂、平頂變體，搭配窗格／比例及四組牆面門窗色。實體與半透明輪廓共用幾何；屋頂色由本局配色決定。 |
| 房屋地基、砂石及水泥面 | [house-build/scene.ts](../src/missions/house-build/scene.ts) · `gravelFill`、`stones`、`slabs`、`completeSlab` | 蓋房子 | 場景內分區表面及填料模型。 |
| 開放式單車庫、車道、步道、盆栽與信箱 | [house-build/garage.ts](../src/missions/house-build/garage.ts) · `createGarage` | 蓋房子 | 沿用地基、側牆、後牆、柱子與平屋頂，面向主屋的一側採矮牆。過關後才組裝。既有庭院拆成獨立車道、12 塊步道磚、兩盆花與信箱。六朵花共用花瓣幾何，花色依房屋配色決定，信箱跟隨門色。入口敞開，容納共用小客車、車門及下車空間；路線在 [arrival.ts](../src/missions/house-build/domain/arrival.ts)。 |
| 道路坑洞、填料、修補面 | [road-repair/road-surface.ts](../src/missions/road-repair/road-surface.ts) · `createRepairSurface` | 修馬路 | 三種破損配置各自共用坑洞、填料及修補面輪廓；整組隨工地換邊。路面塊沿用 `createAsphaltChunk`，依配置調整比例與角度，車斗保留每塊外觀及裝入順序。 |
| 事故碎片 | [traffic-rescue/scene.ts](../src/missions/traffic-rescue/scene.ts) · `debris` | 交通救援 | 場景內九組碎片，每組有三片；依清掃進度移除。 |
| 救援建築、陽台與屋頂平台 | [fire-rescue/scene.ts](../src/missions/fire-rescue/scene.ts) · `awning`、`balcony`、`second-floor-rescue-balcony` | 消防救援 | 場景內兩層建築及不同高度的救援位置。 |
| 道路、標線、路緣、人行道 | 各關 `scene.ts`：[修馬路](../src/missions/road-repair/scene.ts)、[蓋房子](../src/missions/house-build/scene.ts)、[消防](../src/missions/fire-rescue/scene.ts)、[交通](../src/missions/traffic-rescue/scene.ts) | 九關 | 分別建模，尺寸與車道安排由關卡需求決定；尚未共用完整場景模組。修路與蓋房子的底層草地延伸至 300 × 300，配合同方向後退的固定相機，避免直向畫布露出地面邊界與近裁切；實際施工路面與動線不變。碼頭同樣延伸遠水與前景陸地，岸線仍為 z=-3.6。 |
| 樹木與背景建築 | [town-scenery.ts](../src/runtime/town-scenery.ts) | 十二關 | `createTownTree` 有兩種樹冠，`createTownHouse` 用於第 1～6、9、11、12 關，`createStation` 用於第 8、10 關。主屋、消防建築及山坡仍由各關製作。 |
| 工地圍欄 | [house-build/scene.ts](../src/missions/house-build/scene.ts) · `Fences stay behind the site` 區段 | 蓋房子 | 場景內模型，位於施工區後方。 |
| 長椅 | [fire-rescue/scene.ts](../src/missions/fire-rescue/scene.ts)、[town-scenery.ts](../src/runtime/town-scenery.ts) | 消防救援、交通救援、警察隊 | 交通原版已抽為 `createTownBench`，與警察關卡共用；消防版本尺寸不同，仍獨立。 |

## 特效與 2D 圖像

| 類型 | 現有來源 | 注意事項 |
| --- | --- | --- |
| 火苗、水柱、水滴、蒸氣及水漬 | [fire-rescue/scene.ts](../src/missions/fire-rescue/scene.ts) · `flameGroups`、`water`、`droplets`、`steam` | 由幾何與材質建立的動態效果，不是外部素材。 |
| 倒料／澆灌粒子、掃地揚塵、完工紙花 | 各關 `scene.ts`，搜尋 `gravel`、`particles`、`stream`、`dust`、`confetti` | 多個場景內實作；依實際共用需求抽取。 |
| 小手拖曳示範 | [drag-hint.ts](../src/runtime/drag-hint.ts) · `createDragHint` | 十二關共用 SVG 提示。警用重機、行李、浮標從側邊指向目標，列車開門從下方指向門縫。提示偏移不改變手勢投影。 |
| 選關插圖 | [menu.ts](../src/app/menu.ts) 組合十二關手寫 SVG。修路、蓋房子位於 [construction-art.ts](../src/app/construction-art.ts)，消防與交通救援見 [fire-art.ts](../src/app/fire-art.ts)、[traffic-art.ts](../src/app/traffic-art.ts)。 | 與配樂封面共用，獨立於 3D 模型。挖臂、水柱、升桶架與漁船的動作只用於[標題與選關](mission-design.md#標題與選關)。 |
| 車輛圖示、目標光圈及完成畫面插圖 | 各關 `ui.ts` 與 [style.css](../src/style.css) | 介面資產；不能用圖示是否存在判斷 3D 模型是否存在。 |

## 尚未共用的同類模型

修路與蓋房的砂石車保留各自底盤和翻斗原點。修路通行小客車與事故車仍分開實作。
住戶和制服人物共用頭部，身體比例與職業配件依需求區分。
這些是盤點結果，不代表已完成整合，也不要求為了清單一次重構全部模型。
後續任務需要同類物件時，先比較既有版本，選擇來源並記錄沿用或變體的理由。

## 第五關模型沿用與新增（2026-09-26）

| 物件 | 分類與來源 | 保留或新增內容 |
| --- | --- | --- |
| 巡邏警車、受檢小客車 | 沿用／共用：[car.ts](../src/runtime/car.ts) | 車體、警示燈、徽章、配色與比例不變；受檢小客車使用既有 `openingDoors` 選項，查驗後從近側下車。交通關卡保留重新匯出入口。 |
| 警員與受檢者 | 沿用／共用：[emergency-models.ts](../src/runtime/emergency-models.ts) · `createOfficer`、`createPerson` | 兩位警員分別陪同接送與駕駛受檢車離場；受檢者採原居民外觀，通緝身分由查證動畫交代。 |
| 樹木、背景房屋、長椅 | 沿用／共用：[town-scenery.ts](../src/runtime/town-scenery.ts) | 臨檢改版採兩側遠景房屋、前景樹與小長椅，裁減舊街區景深以保留車輛大小。 |
| 交通錐、路障 | 沿用／共用：[traffic-cone.ts](../src/runtime/traffic-cone.ts)、[road-barrier.ts](../src/runtime/road-barrier.ts) | 兩個交通錐與後側路障界定臨檢區；清場後自動撤收。 |
| 街道路面、停靠位與臨檢牌 | 關卡場景：[police-patrol/scene.ts](../src/missions/police-patrol/scene.ts) | 一片連續直路、兩側路緣、停車標線與步行斑馬線；新增低矮手掌圖示臨檢牌，沒有文字辨識要求。 |
| 警用重型機車 | 沿用：[police-patrol/vehicles.ts](../src/missions/police-patrol/vehicles.ts) · `createMotorcycle` | 兩輪、前叉、引擎、整流罩、大風鏡、側箱、警示燈、把手及騎警。兩台以小面積頭盔色標區分；直接拖車選擇出口警戒／領行角色。 |
| 偵防廂型車 | 沿用：同檔 · `createDetectiveVan` | 深藍灰乘用廂型車，長車頭、連續側窗、後窗與尾燈、獨立乘坐艙、座椅、可滑動側門與小型警示燈。左右配置均開朝向玩家的側門。 |
| 一般廂型車 | 保留但本關停用：同檔 · `createDetectiveVan(shapes, false)` | 共用偵防廂型車車體的歷史變體；目前受檢車不使用它，以免輪廓與勤務車混淆。 |
| 舊追捕人物與包包 | 保留但本關不再使用：同檔 · `createSuspect`、`createBag` | 改版移除拿包包、舉手與歸還失物情節，不作為臨檢目標。 |
| 警局插圖、車輛／門圖示、查證提示與選關卡片 | SVG：[police-art.ts](../src/app/police-art.ts)、[police-patrol/ui.ts](../src/missions/police-patrol/ui.ts) | 沿用手寫 SVG 風格，新增側門圖示與兩張身分圖像的查證提示；警局仍為完成畫面插圖。 |

第五關目前為[六步臨檢與拖吊](police-checkpoint-proposal.md)：計程車、載貨平板車依序放行，第三台固定為小客車；停用偵防車的一般廂型車變體。勤務車列為警車、雙重機、偵防車、平板拖吊車。原拖吊車、計程車與棧板貨物已抽為純渲染共用模型，原關匯出 API、幾何、配色與比例不變。沒有新增人物拖曳或辨識車牌玩法。

## 第六關模型沿用與新增（2026-10-03）

| 物件 | 分類與來源 | 保留或新增內容 |
| --- | --- | --- |
| 黃色吊車、綠色材料平板車 | 沿用／共用：[construction-models.ts](../src/runtime/construction-models.ts) | 從蓋房子原模型抽出；原關卡保留 `vehicles.ts` 重新匯出。黃色吊車共用滑輪與吊鉤模型、臂端和抓取中心。六輪平板車沿用原幾何、配色、比例和抓取區。平板車可不建立材料面板，由碼頭顯示兩箱物資。 |
| 工程底盤與連桿助手 | 沿用／共用：同檔 · `createConstructionChassis`、`link` | 原蓋房子車體與連桿計算原樣抽出；蓋房子的砂石車、水泥車仍用相同底盤，未整併救援或修路底盤。 |
| 沿岸小貨船 | 新增：[port-cargo/vehicles.ts](../src/missions/port-cargo/vehicles.ts) · `createCargoBoat`、`cargoBoatOutline` | 低多邊形船殼、尖船艏、開放甲板、側端駕駛艙、窗戶、桅桿與防撞輪胎；四種船色。依運貨方向空船進場或保留可見的兩個甲板貨箱，裝船後載箱離港。 |
| 船形泊位與平板車車格 | 沿用共用光框：[parking.ts](../src/missions/port-cargo/parking.ts) · `createPortParking` | 泊位沿用 `cargoBoatOutline`，車格依六輪平板車尺寸留邊。兩者使用相同的半透明發光平面，對準轉為實線，停妥淡出。只作視覺提示，不修改船車模型或碰撞範圍。 |
| 港內客船 | [port-cargo/vehicles.ts](../src/missions/port-cargo/vehicles.ts) · `createPassengerFerry` | 沿用小貨船船殼輪廓及居民模型，另配客艙側窗、紅屋頂、欄杆與救生圈。三位乘客在外側航道向碼頭工人揮手。 |
| 堆高機 | 新增：同檔 · `createForklift` | 四輪、配重、護頂架、座椅、方向盤、雙立柱升降架與兩支活動貨叉；駕駛沿用制服人物。移動低位叉運；卸船局裝車，裝船局抬高貨叉卸車，同一模型自動升高／插入／退出／降叉。 |
| 棧板物資箱 | 原碼頭模型現抽為共用：[pallet-cargo.ts](../src/runtime/pallet-cargo.ts) · `createPalletCargo`；碼頭保留匯出入口 | 底部木條與可插入的空隙、貨箱、固定條；四面食物蘋果／玩具積木圖樣，轉向後仍可辨識。船上、懸吊、碼頭、叉上與車上共用同一份模型；卸放時轉向對準側面進叉方向。省略貨物身分時建立無圖樣的半透明落點變體，僅提示下一個卸放位置並隨落地淡出。 |
| 碼頭人員與駕駛 | 沿用／既有變體：[emergency-models.ts](../src/runtime/emergency-models.ts) · `createPerson` | 原居民／制服人物與揮手手臂，駕駛以同模型調整顯示比例與位置。未新增另一套人物輪廓。 |
| 背景房屋與樹木 | 沿用：[town-scenery.ts](../src/runtime/town-scenery.ts) | 原交通街景；房屋降低為 0.52 倍高度、0.65 倍寬、0.45 倍深，樹木採 0.65 倍；移到水岸兩端的陸地，讓前方卡車進出、船身與中央工作區保持可見。 |
| 碼頭平台、水面、繫纜柱、防撞墊與繫纜 | 新增：[port-cargo/scene.ts](../src/missions/port-cargo/scene.ts) | 平台、水道及低矮碼頭配件；泊位繫纜接上船側，離港前撤除。取消常駐卸貨方框，改用棧板貨箱落點變體。水面短波紋單向漂移並淡入淡出，船移動時帶短尾波，停船後逐漸消退。 |
| 吊裝吊帶、提示與紙花 | 沿用形體／效果做法：同檔、[drag-hint.ts](../src/runtime/drag-hint.ts) | 依現有圓柱連桿、小手、光圈及幾何紙花做法，狀態與動線由碼頭獨立控制。 |
| 選關、四種運具圖示與城鎮收貨插圖 | 新增手寫 SVG：[port-art.ts](../src/app/port-art.ts)、[port-cargo/ui.ts](../src/missions/port-cargo/ui.ts) | 沿用柔和配色與既有 UI；進城平板車與對岸貨船兩種收貨動畫共用既有運具 SVG 與城鎮外觀，使用持久化時鐘，不新增另一個 3D 城鎮場景。 |

首版四種運具、兩箱物資；貨櫃堆疊與多目的地留待試玩後再討論。

## 第七關模型沿用與新增（2026-10-09）

| 物件 | 分類與來源 | 保留或新增內容 |
| --- | --- | --- |
| 天然大石頭、小石 | 沿用：[rocks.ts](../src/runtime/rocks.ts) · `createBoulder` | 大石保留原半徑 0.57、十二面體、灰褐色材質與旋轉變體。地面、挖斗、車斗使用同一模型；細石使用同函式的小半徑參數，裝車順序保留身分。 |
| 挖土機 | 沿用／抽為共用：[excavator-model.ts](../src/runtime/excavator-model.ts) · `createExcavatorModel` | 原修路模型原樣抽出，履帶、車身、機臂、液壓桿、挖斗及透明抓取範圍不變；原關卡保留 `createExcavatorVisual` 的貨物及畫面規則。 |
| 固定長度機臂幾何 | 共用純 TypeScript：[excavator-arm.ts](../src/runtime/excavator-arm.ts) | 原 3.6／4 長度、樞紐與逆運動學原樣抽出，可指定樞紐；不依賴 Three.js、儲存或關卡狀態。 |
| 綠色清運砂石車 | 沿用：[dump-truck.ts](../src/runtime/dump-truck.ts) · `createDumpTruck(shapes, true)` | 保留原四輪綠色車頭、棕色車斗、底盤長度與後鉸鏈，不加長車斗。先放兩塊底石、第三塊搭在中間，再由鏟裝機倒入砂土填空隙；大石保留原半徑，砂土不墊高石頭。 |
| 道路清掃車 | 沿用／抽為共用：[sweeper.ts](../src/runtime/sweeper.ts) | 原交通清掃車原樣抽出，駕駛室、集塵箱、通風格柵、雙圓刷、底部吸入口、車輪與配色保留；交通關卡保留重新匯出入口。 |
| 小型四輪鏟裝機（2026-10-17） | 新增：[skid-loader.ts](../src/runtime/skid-loader.ts) · `createLoader` | 參考小型四輪鏟裝機的短車體、粗胎、護框、雙側升降臂及寬開口鏟斗。沿用 `createShapes` 車輪／材質與液壓連桿助手；升臂與翻斗獨立活動，鏟斗可見載土。與推土機及挖土機為不同車型。 |
| 推土機 | 新增：[mountain-clearance/vehicles.ts](../src/missions/mountain-clearance/vehicles.ts) · `createBulldozer` | 黃色履帶式車體、駕駛室、排氣管、寬刮板、側翼、刃口、推臂與升降液壓桿；依工作／倒退／離場抬降刮板。 |
| 工程隊員、樹木及通行小客車 | 沿用：[emergency-models.ts](../src/runtime/emergency-models.ts)、[town-scenery.ts](../src/runtime/town-scenery.ts)、[car.ts](../src/runtime/car.ts) | 原制服人物與可動揮手手臂、低多邊形樹木及可變車色小客車；小車採 0.72 比例，無新人物輪廓。 |
| 交通錐與路障 | 沿用：[traffic-cone.ts](../src/runtime/traffic-cone.ts)、[mountain-clearance/scene.ts](../src/missions/mountain-clearance/scene.ts) | 交通錐直接匯入；路障原樣抽為 [road-barrier.ts](../src/runtime/road-barrier.ts) 供兩關共用，離場後才移開。 |
| 山坡、護欄、裝車區與土堆 | 新增場景：[mountain-clearance/scene.ts](../src/missions/mountain-clearance/scene.ts) | 綠色低多邊形山坡、灰褐岩壁、低護欄、山側裝車區、兩條橫向車道的土石堆及細砂土殘留；整關固定視角，側面露出刮板與土堆移動，道路前側與護欄留出倒退／換道空間。山側岩石退讓並擴大裝車區供鏟裝機直達車尾裝料；第一趟倒完就近等待下一堆，細砂殘留與已移走的土堆不阻擋動線。既有形體、材質與天然小石組成。 |
| 山路與中央虛線 | [road.ts](../src/missions/mountain-clearance/domain/road.ts)、[scene.ts](../src/missions/mountain-clearance/scene.ts) | 兩側路緣、等距虛線、小車與小巴的動線共用同一組道路斷面。砂色裝車區獨立於車道。 |
| 小手、目標光圈與紙花 | 沿用：[drag-hint.ts](../src/runtime/drag-hint.ts)、山路 `session.ts`／`scene.ts` | 光圈對應真實土堆、大石與車斗。鏟裝機側向待機時，小手輪流指向兩堆土。拖曳時目標亮黃圈，對準後變為綠色實線。小手、抓取點及左右配置共用同一場景投影。 |
| 選關與五車圖示 | SVG：[mountain-art.ts](../src/app/mountain-art.ts)、[road-vehicle-art.ts](../src/app/road-vehicle-art.ts)、[traffic-vehicle-art.ts](../src/app/traffic-vehicle-art.ts) | 新增山景推土機選關卡片、推土機及小型四輪鏟裝機圖示；原修路／交通車輛圖示原樣抽出供兩關使用，砂石清運圖示將路面塊色換為天然石頭色。 |

2026-10-17 擴充為五車：兩次推土、三次大石裝車、兩次鏟土裝車、一次清運及一次清掃。補路、壓路與倒料場留待試玩後再討論。

## 第八關模型沿用與新增（2026-10-18）

| 物件 | 分類與來源 | 保留或新增內容 |
| --- | --- | --- |
| 計程車 | 既有變體：[car.ts](../src/runtime/car.ts)、[taxi.ts](../src/runtime/taxi.ts) · `createTaxi`；乘客轉運站、小小警察隊及交通救援共用，轉運站保留匯出入口 | 沿用原可開門小客車、透明車窗、中空乘坐艙與四輪，採 1.1 倍；新增黃色配色、車頂燈、棋盤腰線及後座。`openDoors` 新增可選側別與只開後門，預設仍開四門，蓋房子保持原樣。 |
| 公車 | 沿用：[passenger-bus.ts](../src/runtime/passenger-bus.ts) · `createBus(shapes, 'bus')` | 平車頭、低乘客艙、連續側窗、寬折門、座椅、中央走道、入口階梯與站牌式車頭／側面識別；四組柔和配色。乘客從實際門洞下車，不採工程卡車底盤。 |
| 校車 | 沿用：[passenger-bus.ts](../src/runtime/passenger-bus.ts) · `createBus(shapes, 'school')` | 黃色長車頭、深色腰線、較短客艙、窄折門、階梯與隨開門展開的停車指示臂。與公車／遊覽車共用客艙建構基礎，但車頭、比例及辨識零件不同。 |
| 遊覽車 | 沿用：[passenger-bus.ts](../src/runtime/passenger-bus.ts) · `createBus(shapes, 'coach')` | 高客艙、大側窗、乘客前門、下方中空行李艙與可掀側艙門，四組配色。行李平放後進入真正的艙內，旅客走階梯上車。 |
| 行李箱 | 新增：同檔 · `createSuitcase` | 寬 1.02 的箱體、輪子、伸縮拉桿、提把與行李牌；下車時隨旅客帶到月台，幼兒拖入遊覽車行李艙。自動裝載時轉為平放，保留配色與身分。入艙後以車內固定座標同步車身位置與轉角，連提把都保留在艙內，離站不再偏離車體。 |
| 六位乘客 | 沿用／既有變體：[resident.ts](../src/runtime/resident.ts) · `createResident` | 原蓋房子居民原樣抽出；原身體、頭、活動手臂與雙腿不變。兩位學童縮為 0.72 倍、加背包；居民／旅客採 0.86 倍，旅客加帽子；三種服裝組合。 |
| 站務員 | 沿用：[emergency-models.ts](../src/runtime/emergency-models.ts) · `createPerson(shapes, true)` | 保留原制服人物，校車上客時走到入口引導再回原位；末班車離站時在月台邊揮白手套，使用原雙腿交替踏步走回候車亭入口。 |
| 站房、樹木、長椅 | 沿用：[town-scenery.ts](../src/runtime/town-scenery.ts) | 站房以原背景房屋的 1.25 倍寬、0.62 倍高、0.85 倍深變體；原長椅採 0.45 倍，候車亭移至右端，不遮擋候車乘客。 |
| 月台、候車亭、站牌與等候車位 | 關卡既有配件重排：[passenger-transfer/scene.ts](../src/missions/passenger-transfer/scene.ts) | 一條連續低矮月台與三組候車點，右端開放亭、原圖像站牌。前側為獨立計程車停靠彎及大型車停靠彎，中間低矮植栽；後側是校車、遊覽車路邊等候格。道路寬 5 公尺、左進右出，以箭頭代替中央分隔線。鋪面、路徑、停靠位與人行區共用 `domain/terminal.ts` 座標。 |
| 四車圖示、選關插圖 | 新增 SVG：[transfer-art.ts](../src/app/transfer-art.ts) | 沿用手寫 SVG、柔和色彩與既有進度列；圖示對應平頭公車、頂燈計程車、長車頭校車及高客艙遊覽車。 |

首版四車、六位乘客與一只行李，不追加收費或乘客分類操作。
依已確認的單向配置圖重排場地，沿用全部四車、人物、站房、樹木、長椅、候車亭及站牌模型；不新增車種或改造車體。
四車從左側進站、向右離站，校車不再迴轉；校車與遊覽車先駛入後側等候格，再向前靠入大型車彎，計程車在專用彎內接送。
月台改為連續矩形，與兩個柏油停靠彎清楚分離；車輛斜向進出時保留整車及後視鏡淨空，路面方向箭頭全部朝右。
每局隨機由校車或遊覽車與計程車同行，另一台大型車最後到站；沿用相同車體、停靠位及各自等候格，進場、提示和乘客依本局安排切換。

## 第九關模型沿用與新增（2026-10-24）

| 物件 | 分類與來源 | 保留或新增內容 |
| --- | --- | --- |
| 道路清掃車 | 沿用：[sweeper.ts](../src/runtime/sweeper.ts) · `createSweeper` | 原車身、配色、雙圓刷、吸入口與抓取範圍保持；第九關控制逐段清掃、輪刷轉動及收刷後匯出；新增可選 `stow`，預設展刷外觀與其它關卡保持原樣。 |
| 資源回收車 | 既有變體：[sanitation/vehicles.ts](../src/missions/sanitation/vehicles.ts) · `createRecyclingTruck` | 原 `createFlatbed(shapes, false)` 六輪整車與空平板，新增低護欄、回收標誌與可放下的近側板；四種配色。紙箱與瓶籃直接放在真實車斗內，保留原平板尺寸。 |
| 垃圾車 | 新上裝、沿用底盤：同檔 · `createGarbageTruck` | 共用 `chassis` 駕駛室／底盤／四輪，黃色密閉車廂、真正開口的車尾料斗、可動壓縮板、後升桶架與連桿；垃圾袋進口後才收起。 |
| 廚餘車 | 新上裝、沿用底盤：同檔 · `createFoodTruck` | 相同底盤搭配較短密閉收集車廂、食物標誌、分段屋頂真實開口、活動頂蓋與側升桶架；不以回收平板換色代替車體。 |
| 帶輪垃圾桶／廚餘桶 | 新增：同檔 · `createBin` | 中空桶身、輪子、把手、活動蓋與可見內容物；廚餘桶以食物圖樣及棕色辨識。單一模型隨掛架抬升、翻轉、降回人行道；廚餘車側架行車時收折。 |
| 垃圾袋、紙箱束、空瓶籃、鋁罐籃、報紙束 | 新增：同檔 · `createCollectible` | 綁口低多邊形袋、三層束帶紙箱、瓶／罐共用護欄籃框、六個帶拉環的鋁罐及有印刷線條的白色報紙束；回收物四選二，每件依實際底面高度貼合原車斗，形狀識別，無分類測驗，裝卸與車上共用相同物件。 |
| 居民與清潔隊員 | 沿用：[resident.ts](../src/runtime/resident.ts)、[emergency-models.ts](../src/runtime/emergency-models.ts) | 原居民及制服人物與可動手臂；居民組合保留成人／孩子比例變化。 |
| 房屋、樹木與長椅 | 沿用：[town-scenery.ts](../src/runtime/town-scenery.ts) | 原街景模型，房屋降低，樹木移至兩端；人行道與收運作業區分開，露出車尾與近側。 |
| 收運場地、落葉碎屑與倒料粒子 | 新增場景：[sanitation/scene.ts](../src/missions/sanitation/scene.ts) | 主道路、置中分隔線、近側獨立收運停車彎、斜向匯入／匯出、低路緣、人行道與泊位標線；兩套工作區座標由 `domain/site.ts` 共用到畫面、命中、提示及驗證。 |
| 選關與四車圖示 | 新增 SVG：[sanitation-art.ts](../src/app/sanitation-art.ts) | 選關以升桶垃圾車為主；垃圾／回收／廚餘圖示新增，清掃車圖示直接沿用原交通關卡。 |

每局四車、兩袋、兩次不同方向的升桶、四種回收物中的兩件及一次清掃；回收／廚餘出場次序隨機，多站巡迴與處理場卸貨暫緩。


## 第十關模型沿用與新增（2026-10-31）

| 物件 | 分類與來源 | 保留或新增內容 |
| --- | --- | --- |
| 六位乘客、站務員 | 沿用：[resident.ts](../src/runtime/resident.ts)、[emergency-models.ts](../src/runtime/emergency-models.ts) | 原人物輪廓、可動腿／手臂，成人及孩子比例；孩子背包沿用轉運站形體，不新增另一套人物。 |
| 房屋、樹木、長椅 | 沿用：[town-scenery.ts](../src/runtime/town-scenery.ts) | 原模型縮放使用，站房降低、樹木與長椅退至兩端，讓出列車與轉乘路徑。 |
| 高鐵、區間車、捷運、低地板輕軌 | 新增：[rail-transfer/vehicles.ts](../src/missions/rail-transfer/vehicles.ts) · `createTrain` | 2026-11-01 改為八節高鐵、六節區間車、六節捷運及雙節輕軌；各車身／首節門位置共用純 `domain/formation.ts`。高鐵為 2.35 長、同時收窄降低的流線鼻端；區間車較高銀色方頭、黃色端側面。高鐵和區間車門寬分別為 0.98 和 1，首節上車門採琥珀色；捷運深色包覆前窗、每節雙寬門及雙冷氣箱；輕軌低入口、大窗與鉸接／集電弓。鋼輪轉向架位於客艙底部，長車體向畫面外延伸。四種配色，車輪隨位移轉動，換端時切換頭尾燈。 |
| 軌道、止衝擋、月台、緩坡與中央大廳 | 新增場景：[rail-transfer/scene.ts](../src/missions/rail-transfer/scene.ts) | 四條獨立軌道、枕木、實體止衝擋、近側月台及連通步道；2026-11-01 月台向兩側延伸至畫外，首節與上下車位置保留可見。左右配置由純 `domain/station.ts` 共用給模型、人物、抓取與提示。 |
| 維修車、貨運列車 | [service-trains.ts](../src/missions/rail-transfer/service-trains.ts) | 前排黃色升降台維修車，後排柴油機車牽引雙貨櫃平車。共用鋼輪轉向架，停妥後整列可見。 |
| 選關及四車圖示 | 新增手寫 SVG：[rail-art.ts](../src/app/rail-art.ts) | 沿用柔和配色，輪廓對應四種軌道車，沒有新增外部圖像資產。 |

現行第十關以本節補充原九關盤點；不改寫上方歷史盤點範圍。完整流程與首版限制見[列車轉乘](rail-transfer.md)。

## 第十一關模型沿用與新增（2026-12-12）

| 物件 | 來源 | 辨識特徵及沿用方式 |
| --- | --- | --- |
| 稻穀貨車 | [共用砂石車](../src/runtime/dump-truck.ts)的綠色變體 | `createDumpTruck(shapes, true)`，原車斗放平、隱藏土料，農場補尾板和稻穀堆。 |
| 平板貨車 | [六輪平板車](../src/runtime/construction-models.ts) | `createFlatbed(shapes, false)`，3.6 × 1.88 貨台加低止擋，兩個草捲中心在 −0.5 和 1.2，放妥才固定。 |
| 夾草機 | [共用短車身](../src/runtime/skid-loader.ts)及[農具](../src/missions/farm-harvest/vehicles.ts) | 山路維持原鏟斗，農場使用同一組護框、輪胎、雙臂與液壓桿。改裝雙側弧形抱夾，車邊收起夾尖避讓。 |
| 收割機、曳引機、圓捆機、草捲 | 新增於 [vehicles.ts](../src/missions/farm-harvest/vehicles.ts) | 珊瑚紅寬割台、撥禾輪、卸穀管，草綠大小輪曳引機與橘色拖掛、拾取輪、圓窗及可掀後蓋。直徑 1.45、寬 1.35 的稻草捲兩端有螺旋。 |
| 水稻、稻茬、稻草、田埂與農路 | 新增於 [field.ts](../src/missions/farm-harvest/field.ts) | 依割台、車尾和拾取輪位置更新分批繪製的植株。[稻穀貨車的發光車格](../src/missions/farm-harvest/scene.ts)貼合農路，隨場地鏡射。農夫是戴草帽的共用居民，沿用貓狗、房屋和樹。 |
| 選關卡片、五車圖示 | [farm-art.ts](../src/app/farm-art.ts) | 選關插圖、任務徽章和底部進度圖卡共用手繪 SVG。 |

## 第十二關海上捕魚（2026-12-13）

| 模型 | 來源 | 沿用與變體 |
| --- | --- | --- |
| 四船共用船殼、甲板、護欄、輪胎、水紋 | [boats.ts](../src/runtime/boats.ts) | 從碼頭搬貨抽出 `createCoastalBoat`、`cargoBoatOutline`、`waterStroke`。既有貨船保留後艙與配色。新船的原點、船形泊位和縮放使用同一船殼輪廓。 |
| 釣魚小艇、升網漁船、捕蟹船、拖網船 | [vehicles.ts](../src/missions/sea-fishing/vehicles.ts) | 敞篷小艇加座板、舷外機、釣竿與紅白浮標。小艇與捕蟹船共用加寬的浮標及白色腰帶。兩艘後艙船分用四角方網和浮球蟹籠。前艙拖網船有尾架、捲筒和錐形網袋。 |
| 漁夫、碼頭接籃員、漁獲 | [catch.ts](../src/missions/sea-fishing/catch.ts)、[人物](../src/runtime/emergency-models.ts)、[共用籃框](../src/runtime/basket.ts) | `createPerson` 加帽沿與救生衣。清潔隊資源籃拆出 `addBasket`，漁獲籃放大加框。新增長尾魚、圓身魚、條紋魚、雙螯螃蟹。掛線、入網、起籠、入籃與卸岸依階段呈現。 |
| 漁港、島礁與漁村 | [scene.ts](../src/missions/sea-fishing/scene.ts) | 沿用 [天然岩石](../src/runtime/rocks.ts)、[樹與房屋](../src/runtime/town-scenery.ts)、[停靠框](../src/runtime/parking.ts)。半透明海面下能看到網底。新木棧板、救生圈、繫纜與堆放區位在近岸。 |
| 休閒船三型 | [leisure.ts](../src/missions/sea-fishing/leisure.ts) | 沿用共用沿岸船殼、甲板、護欄與水紋。白色遊艇加雙層深色舷窗與露天甲板，藍色帆船加弧形雙帆、彩條和桅旗，紅白快艇加雙座、斜擋風玻璃、雙舷外機與延長的尾浪。 |
| 乘客、兩組家庭與貓 | [harbor.ts](../src/missions/sea-fishing/harbor.ts) | 沿用 `createResident` 和 `createCat`。岸上兩大兩小分別為 1.54、1.14 倍。小貓繞過大人後在第一籃旁坐下聞魚。第三籃沿用原螃蟹的雙螯關節。 |
