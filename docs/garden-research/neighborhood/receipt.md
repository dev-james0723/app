# Garden 鄰里候選：實作與驗證記錄

2026-09-09 · **本機候選已驗證，未執行正式 migration、push 或 deployment。**

[互動完整計劃](plan.html) · [Markdown 原稿](long-term-plan.md) · [世界預覽](preview.png)

## 這一輪補上了甚麼

- 四座永久可購買浮島，以小橋連接主島。鍵盤、觸控和點擊導航共用土地邊界，未買土地不能走進去。價格依次為 60、180、420、900 tokens。
- 六類商店物件，16 格／島，可旋轉、搬移或收回儲物箱。伺服器管理價格、錢包、收支紀錄和 revision；回覆遺失後沿用同一 command ID，重新載入也可查回，避免重複扣款。
- 起始 120 tokens；符合條件的既有 Garden grant 一次 20，每日探險完成一次 5。生活 grant 的可用性依賴 Living Pond 的正式啟用和核實規則。沒有真錢支付或玩家轉帳。
- Jun、Hana、Bo 三位常駐角色，衣著／配件不同，沿用既有角色步態；可保存花園暱稱與四種衣服配色。
- 邀請可設定 1／6／24 小時及 1／5／10 位不同訪客。預設不分享生活記錄，最多逐筆選 12 個 goals／projects／role models，狀態和專案任務完成百分比另行選擇。
- 主人可停止整張邀請的資料分享、撤銷邀請或結束某位訪客。訪客每 10 秒重新核實權限，讀取失敗即收起內容；已知期限另有本機計時器。主人與訪客同意才顯示到訪化身，支援揮手。
- 恢復五隻已存在的 GLB 寵物和預覽／選擇器。補正語言 middleware 把模型網址轉成頁面的問題，只放行五個已知公開模型，其餘花園頁和私有寵物 API 保持登入保護。
- 保留既有天空、雲、日夜、遊戲天氣、音效、自然動作、玻璃 HUD、左右搖桿及 pinch；把按鈕、滾輪和 pinch 的縮放上限統一到 48，方便查看擴張世界。

## 主要驗證

| 檢查 | 結果 | 證據 |
| --- | --- | --- |
| 程式／動作／路由與登入回歸 | **50 tests / 9 files passed** | [unit-tests.log](../../../artifacts/garden-neighborhood/unit-tests.log) |
| 真正本機 PostgreSQL，獨立 SQL 連線、合成帳戶 | **24 checks passed** | [database.json](../../../artifacts/garden-neighborhood/database.json) |
| 優化 Next build，Garden／Visit／Settings 等指定路由，含完整引用的 scoped TypeScript | **passed** | [build.log](../../../artifacts/garden-neighborhood/build.log)、[typecheck-scoped-final.log](../../../artifacts/garden-neighborhood/typecheck-scoped-final.log) |
| 修改範圍 ESLint，包含後續 middleware／訪客修正 | **passed** | [lint.log](../../../artifacts/garden-neighborhood/lint.log)、[lint-final.log](../../../artifacts/garden-neighborhood/lint-final.log) |
| 瀏覽器：購買、佈置、走橋、斷線重試、兩帳戶分享、揮手、停止分享、撤銷、到期、fallback、寵物、手機等 | **17 groups passed** | [checks.json](../../../artifacts/garden-neighborhood/browser/checks.json) |
| 互動計劃：15 個完整章節、4 個時間尺度、代幣算例與零收入、390px 畫面 | **passed** | [plan-checks.json](../../../artifacts/garden-neighborhood/plan-checks.json) |
| 常駐鄰居、代幣扣除、暱稱／衣服配色 reload | **2 checks passed** | [resident-checks.json](../../../artifacts/garden-neighborhood/browser/resident-checks.json) |
| 所有五個 GLB 在實際本機 HTTP 路由返回 200 和 glTF magic；私有頁仍為 307／API 401 | **passed** | `preset-routing.test.ts`；實際路由另經 fetch 驗證 |

資料庫證據記錄五個輸入 migration 的 SHA-256，本輪結束前與目前檔案逐一匹配。涵蓋併發初始化、重試不重扣、不能透支、原始資料隔離、選擇未擁有來源被拒、最後一個邀請名額競爭、猜碼節流、過期／撤銷／踢出等。

瀏覽器使用實際本機 SQL 和合成登入身分橋接，**不是正式 Supabase Auth／PostgREST 的端到端驗收**。fixture 只監聽 loopback；優化輸出 `.next-neighborhood-verify` 及其登入橋接不可部署。測試開始前會比對來源雜湊，避免用舊 build 驗證新檔案。

### 全站 typecheck 的限制

`validation_unavailable`：本輪全站 `tsc --noEmit` 因另一個 UX build 的 generated type 檔案在執行時缺失而中斷（TS6053），不能報成全站通過。缺失路徑均在 `.next-ux-launch-followup/types/app/[locale]/(protected)/`，為 `bucket-list/page.ts`、`knowledge-base/page.ts`、`relationship/page.ts`、`vault/page.ts`。原始錯誤完整保存在 [typecheck-full.log](../../../artifacts/garden-neighborhood/typecheck-full.log)。Garden 完整引用範圍的 scoped typecheck 和優化 build 已通過；沒有修改其他工作中的產物或全站 tsconfig 來隱藏錯誤。

### 測得的圖形負載

壓力資料是合成場景：四座島、64 件已放置物件、3 位 NPC 和 3 位訪客化身。

- 本機桌面 Chrome：176 draw calls、316,440 triangles，8 個採樣約 59–60 fps。
- 390px／touch／reduced-motion 手機模擬：147 draw calls、274,232 triangles，最後採樣 58 fps。
- 只有一個遊戲 canvas；本輪流程沒有未處理的 JS、shader 或 hydration 錯誤。

[桌面採樣](../../../artifacts/garden-neighborhood/browser/desktop-performance.json) · [手機採樣](../../../artifacts/garden-neighborhood/browser/phone-performance.json)。這些數字描述本機瀏覽器，不代表真手機 GPU、熱量、耗電或長時間穩定性。

## 可查看的畫面

- [四島佈置場景](../../../artifacts/garden-neighborhood/browser/world-wide.png)：合成滿佈置測試，非真人帳戶購買紀錄。
- [角色實際走過新橋](../../../artifacts/garden-neighborhood/browser/first-island.png)
- [繁中手機商店](../../../artifacts/garden-neighborhood/browser/store-phone-zh.png)
- [訪客手機世界](../../../artifacts/garden-neighborhood/browser/visit-phone.png)
- [訪客只見到選中的三筆資料](../../../artifacts/garden-neighborhood/browser/shared-cards-phone.png)
- [鄰居招募與外觀保存](../../../artifacts/garden-neighborhood/browser/neighbours-desktop.png)
- [無 WebGL 概覽](../../../artifacts/garden-neighborhood/browser/visit-fallback.png)
- [完整計劃的桌面預覽](../../../artifacts/garden-neighborhood/plan-desktop.png)

早期失敗截圖和影片保留在 evidence 目錄中；完成狀態以最新 `checks.json` 和此 receipt 為準。曾修正 SQL `source` 名稱與 Tasks 欄位衝突、公開 GLB 被語言路由攔截、測試未等待寫入完成及觸控測試目標被捲出視窗等問題；相關回歸檢查已留在測試程式。

## 重現命令

從 `app/` 執行；此機可用的 Node 22 為 `/private/tmp/garden-node22/node_modules/node/bin/node`。

```bash
node node_modules/typescript/bin/tsc --project tsconfig.neighborhood-verify.json --noEmit
node scripts/verify-garden-neighborhood-db.mjs
node scripts/build-garden-neighborhood-verify.mjs
node scripts/build-garden-neighborhood-verify.mjs serve
```

另開終端執行 UI：

```bash
PLAYWRIGHT_BROWSERS_PATH=/private/tmp/garden-neighborhood-playwright \
GARDEN_VERIFY_PGLITE=/private/tmp/garden-db-verify/node_modules/@electric-sql/pglite/dist/index.js \
node scripts/verify-garden-neighborhood-ui.mjs

GARDEN_VERIFY_PGLITE=/private/tmp/garden-db-verify/node_modules/@electric-sql/pglite/dist/index.js \
node scripts/verify-neighborhood-residents.mjs

node scripts/build-neighborhood-plan.mjs
node scripts/verify-neighborhood-plan.mjs
```

此機既有 `/opt/homebrew/bin/ffmpeg` 透過專用暫存路徑供 Playwright 錄影使用，沒有安裝全域套件。暫存工具在重啟／清理後可能不存在，應重新提供相應本機測試依賴，不能把「缺少測試 runtime」當成產品已驗證。

## 檔案與候選備份

[候選來源清單](../../../artifacts/garden-neighborhood/candidate-files.json) 逐項列出來源、測試、模型及雜湊；[來源備份](../../../artifacts/garden-neighborhood/candidate-source.tar.gz) 保存這一輪明確範圍。它是一份本機來源候選，**不是可直接部署的獨立 checkout**。沒有包含 `.env`、憑證或真人資料，也沒有打包整個混有其他工作的 working tree。

主要新增：`GardenNeighborhoodPanel.tsx`、`GardenVisitExperience.tsx`、`neighborhood-world.ts`、`neighborhood.module.css`、`neighborhood-config.ts`、Visit route、預設寵物 UI／資產、測試與計劃。整合／修正：`GardenAdventure.tsx`、`AdventureScene.tsx`、移動與碰撞、presentation、neighborhood hook／repository／schema，以及 `src/middleware.ts`。完整 44 個候選路徑以清單為準。

## 尚未執行與下一步

1. **正式 migration、push、deploy 都未執行。** 新功能旗標 `NEXT_PUBLIC_ENABLE_GARDEN_NEIGHBORHOOD` 預設關閉。正式啟用需先審核 `20260909025956_garden_neighborhood.sql`、確認已發佈基線與相關 Garden migration，再套用及用正常 build 開啟旗標。若一併啟用 Living Pond，需要與主 Garden 工作核對其 migration 和旗標；不可直接套用本機 fixture 設定。
2. **相片 → 3D 尚未完成正式服務驗收。** 既有上傳、provider/job 管線仍需有效環境設定、成本上限與使用者批准的實際生成；本輪未送出相片、未建立付費生成工作。恢復五隻預設寵物不代表所有使用者照片已可自動變成自然動畫模型。
3. 訪客角色目前是本機化身動畫，並非即時多人位置同步。第一版只分享土地／已放置物件／鄰居／植物收藏外觀與明確勾選的資料；沒有分享完整 Living Pond 建造狀態或私人相片寵物模型，也不允許訪客修改主人世界。
4. 天氣目前仍是明確標示的遊戲天氣；真實所在地天氣、跨裝置氣候同步、完整年季循環屬長期計劃。
5. 真手機傾斜感測、觸感與效能需實機驗收。另一個已恢復的傾斜控制工作回報本機完成；主 Garden 的 Habits／Living Pond 工作仍由其原任務處理，本輪沒有將它標成已發佈。
6. 10–20 年計劃中的人生章節、紀念物、持續內容、匯出／離線閱讀、備份還原演練及真正多人同步尚屬分期設計，沒有把四座島等同二十年留存保證。

下一個正式步驟是審核候選及 production 啟用範圍，獲得明確批准後，在正式帳戶完成「購買 → reload → 兩帳戶邀請 → 撤回」驗收。發佈工具提示現有 Vercel CLI 54.18.3 較舊；建議發佈前以 `npm i -g vercel@latest` 更新，本輪沒有執行全域安裝。
