# 天空群島與商店 V2 · 本機候選方案

## 體驗與生活循環
完成生活行動 → 累積花園代幣 → 選擇方向與土地 → 買家具 → 按格子佈置 → 帶寵物散步。無離線懲罰、無真金白銀付款。

## 島嶼與空間
12 座永久擴張島：4 座小島（4×4、半徑6、60/80/100/120代幣），每個方向連一座中島（6×6、半徑9、180代幣），再連大島（10×10、半徑14、520代幣）。大島直徑28接近主島30.2。總共608格；大型物件佔多格，格數不等同家具件數。主島原有生活池、探險空間保留。

四個方向自由選擇，只要求買入橋另一端的父島，不再依四島固定購買次序。小島原有16格和座標不變，舊存檔保留；新價格只適用之後購買，不追扣或補發歷史款項。每方向的小→中→大橋都有明確進入點，行走、點擊導航與碰撞使用同一土地資料。

可佈置矩形格位在島內，外圍留下步行環道。大型家具為2×1、2×2，旋轉時計算完整佔地，伺服器拒絕越界、重疊、未購地及過期版本。移動、旋轉、收回免費。手機大格板可橫向捲動，按鈕保留44px。

## 商店
60項物件、7類。保留6項舊物件，增加18種模型家族各3款（不同輪廓/配件），具中英文名稱、價格、顏色、佔地；搜尋和分類降低長清單負擔。容量240件，此輪不宣稱無限島嶼或無限物件。低階手機性能仍需實機確認。

## 寵物
Settings 頁頂部增加直接入口與寵物圖片選擇；5款模型免費現成，不依賴個人寵物生成服務。選擇時同步打開陪伴顯示。保留帳戶在此裝置上的偏好，明示這不是跨裝置同步。設定及遊戲共用同一份偏好。實測 Settings→選擇→Garden→模型載入→重新整理。

## 驗證與發布界線
新增 migration，保留舊 migration。以本機資料庫驗證價格/購地父子關係/庫存/大物件旋轉碰撞/重試不重扣；以測試走過12座橋，以瀏覽器驗證商店與寵物。本輪為本機實作候選，正式migration、push與deploy另需明確授權。

## 60件商店目錄

| 物件 | 英文 | 代幣 | 佔地 |
|---|---|---:|---|
| 野花花圃 | Wildflower planter | 20 | 1×1 |
| 黃昏暖燈 | Evening lantern | 25 | 1×1 |
| 橡木閱讀椅 | Oak reading bench | 30 | 1×1 |
| 小鳥飲水台 | Bird water bowl | 40 | 1×1 |
| 花開小樹 | Blossom tree | 45 | 1×1 |
| 攀藤玫瑰拱門 | Climbing rose arch | 60 | 1×1 |
| 橡木餐椅 | Oak dining chair | 24 | 1×1 |
| 軟墊休閒椅 | Cushioned lounge chair | 31 | 1×1 |
| 圓背花園椅 | Round garden chair | 38 | 1×1 |
| 圓形茶几 | Round tea table | 35 | 1×1 |
| 方形咖啡枱 | Square cafe table | 42 | 1×1 |
| 長餐枱 | Long dining table | 49 | 2×1 |
| 三腳木凳 | Three leg stool | 15 | 1×1 |
| 蘑菇小凳 | Mushroom stool | 22 | 1×1 |
| 藤編腳凳 | Woven footstool | 29 | 1×1 |
| 花園躺椅 | Garden daybed | 65 | 2×1 |
| 雙人梳化 | Two seat sofa | 72 | 2×1 |
| 閱讀貴妃椅 | Reading chaise | 79 | 2×1 |
| 戶外書架 | Bookcase | 40 | 1×1 |
| 盆栽梯架 | Plant ladder | 47 | 1×1 |
| 收藏展示櫃 | Display cabinet | 54 | 1×1 |
| 雙層噴泉 | Tiered fountain | 70 | 1×1 |
| 石壁出水口 | Stone water spout | 77 | 1×1 |
| 蓮花小池 | Lotus pool | 84 | 1×1 |
| 小鳥石雕 | Little stone bird | 35 | 1×1 |
| 月亮雕塑 | Moon sculpture | 42 | 1×1 |
| 禪意疊石 | Stacked zen stones | 49 | 1×1 |
| 鬱金香盆栽 | Tulip pot | 18 | 1×1 |
| 仙人掌盆栽 | Cactus pot | 25 | 1×1 |
| 香草長盆 | Herb trough | 32 | 1×1 |
| 山間松樹 | Mountain pine | 45 | 1×1 |
| 雪頂冷杉 | Snow tipped fir | 52 | 1×1 |
| 小雪松 | Young cedar | 59 | 1×1 |
| 紅菇群 | Red mushroom cluster | 16 | 1×1 |
| 金色林菇 | Golden woodland mushrooms | 23 | 1×1 |
| 藍色精靈菇 | Blue fairy mushrooms | 30 | 1×1 |
| 青苔大石 | Mossy boulder | 12 | 1×1 |
| 水晶簇 | Crystal cluster | 19 | 1×1 |
| 卵石小景 | Pebble garden | 26 | 1×1 |
| 野餐格仔毯 | Picnic blanket | 26 | 2×2 |
| 圓形藤織地毯 | Round woven rug | 33 | 2×2 |
| 靜心地墊 | Meditation mat | 40 | 2×2 |
| 白色尖頂籬笆 | Picket fence | 20 | 1×1 |
| 原木橫欄 | Rustic rail fence | 27 | 1×1 |
| 攀葉格柵 | Leaf trellis | 34 | 1×1 |
| 歡迎木牌 | Welcome sign | 18 | 1×1 |
| 步道方向牌 | Trail signpost | 25 | 1×1 |
| 咖啡餐牌 | Cafe menu board | 32 | 1×1 |
| 小鳥餵食屋 | Bird feeder | 28 | 1×1 |
| 寵物餐枱 | Pet bowl stand | 35 | 1×1 |
| 寵物休息窩 | Pet resting basket | 42 | 1×1 |
| 收成竹籃 | Harvest basket | 22 | 1×1 |
| 野餐藤籃 | Picnic hamper | 29 | 1×1 |
| 園藝工具箱 | Gardening tool crate | 36 | 1×1 |
| 開放花園亭 | Open garden pavilion | 120 | 2×2 |
| 玫瑰花頂涼亭 | Rose roof gazebo | 127 | 2×2 |
| 茶敘小亭 | Tea pavilion | 134 | 2×2 |
| 觀星望遠鏡 | Stargazing telescope | 55 | 1×1 |
| 圓球庭園燈 | Globe garden lamp | 62 | 1×1 |
| 三頭街燈 | Three light lamp post | 69 | 1×1 |
