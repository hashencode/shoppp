---
title: Fashion Store 下单、装修与移动购物体验优化 - Plan
type: fix
date: 2026-12-03
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Fashion Store 下单、装修与移动购物体验优化 - Plan

## Goal Capsule

让买家能用真实地址购买选中的商品，在价格变化后继续结账；让商家在装修时看见顾客发布后会看到的品牌、活动和商品内容。

**独立计划。** 以当前检出的 Fashion Store 1.3.0 和 [12 月 3 日店面核查图集](../../.artifacts/screenshots/2026-12-03-consumer-theme-audit/index.html) 为起点。图集来自本地公开构建和样例店铺，调价与地址回传使用模拟接口。由本计划持有 U1–U9 的实现、验证和截图交付。[产品总计划](2026-08-13-001-refactor-shoppp-product-master-plan.md) 中的 REL-Pre-DC 继续暂停。已有[后台装修编辑器计划](2026-11-27-2307-refactor-admin-conformance-and-theme-editor-rebuild-plan.md)拥有编辑器基础能力，本计划只处理下述可复现差异。

**执行检查点**　2026-12-03 已完成 U1–U9。本地 Fashion Store 由 1.3.0（配置版本 4）升级到 1.4.0（配置版本 5）。开工前冻结公开店面和装修后台，保留 21 张原图。交付包含 21 组逐对检查的截图与 7 张结果图。[完整图集](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html)

| 单元 | 实际验收结果 | 证据 |
|---|---|---|
| U1 配送 | 加拿大可填 Ontario；运费估算保留原地址和已选运送方式。旧方式停用后可改地址，加载旧地址期间不会覆盖新输入。 | [地址对比](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/address.html) · [4 项浏览器回归](../../.artifacts/qa/2026-12-03-fashion-store-purchase-ux/u1-final.log) |
| U2 调价 | 衬衫 $60 → $65，键盘确认后恢复结账。再次涨到 $70 时旧确认失效，确认失败可重试或移除。 | [调价对比](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/price.html) · [购物车与目录 API](../../.artifacts/qa/2026-12-03-fashion-store-purchase-ux/api-final.log) |
| U3 回链 | 购物车与结账摘要的毛衣、衬衫四个链接均实点核对了路径和标题。已下架的变体仍可移除。 | [双商品对比](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/product-links.html) · [实点记录](../../.artifacts/qa/2026-12-03-fashion-store-purchase-ux/after-journey-evidence.json) |
| U4 结账控件 | 移除了无处理方的 Apply、Update cart、公司名、订单备注和登录入口；保留收件、条款及付款操作。 | [购物车与结账](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html#u4) |
| U5 活动 | 后台与店面均验证品牌海报、系列和单品去向，自动起价为 $65 / $189，手填活动价可保留。待核实商品不计入起价。 | [装修与公开效果](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html#u5) |
| U6 品牌 | 未上传 Logo 时两端显示测试店名 Editor fixture store。上传标志与隐藏标志两种配置也在两端验证。 | [页眉和页脚](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html#u6) · [公开页断言](../../.artifacts/qa/2026-12-03-fashion-store-purchase-ux/public-brands.log) |
| U7 商品资料 | 有权限时从衬衫预览打开对应商品表单；原标签保留商品与未保存草稿。商品修改随所选发布目录生效。 | [装修入口与商品表单](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html#u7) |
| U8 系列 | Blue + M 仅匹配毛衣。价格按可售变体排序，无库存的单规格卡可浏览详情；服务失败时可重试或清除。 | [手机筛选对比](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html#u8) |
| U9 手机详情 | 375 × 812 首屏同时显示衬衫名称、现价和主图，选码处可查实际材质。桌面购买区、图集放大与键盘操作通过。 | [首屏与选码](../../.artifacts/screenshots/2026-12-03-fashion-store-purchase-ux/index.html#u9) |

组合验收在本地公开构建完成。买家筛选毛衣、加入衬衫、接受新价并核对两件商品，以 Ontario 测试地址和 $5 运费进入托管测试交接，应付 $259。浏览器使用模拟库存、交易及支付响应；购物车、报价与确认另由 Workers / D1 集成测试验证。店面 410 项测试通过，其中 4 项发布配置发现测试在使用店面自身 Playwright 依赖的隔离目录运行。后台已完成定向测试、文件 lint 和测试构建。文字核查同时确认保留了决定应付价的 Accept new price。[组合验收记录](../../.artifacts/qa/2026-12-03-fashion-store-purchase-ux/after-journey-evidence.json)


---

## Product Contract

### Summary

买家能找到有合适规格的商品，核对同一件商品和最新价格，用受支持的地址进入托管支付。商家能从具体商品预览进入资料编辑，也能在发布前判断首页活动能否点击。

### Problem Frame

核查中，加拿大地址只能选三个美国州，运费估算把城市当成了街道；购物车显示“6000 到 6500 minor units”却无法确认；点击订单里的毛衣打开了衬衫。装修页里可以留下空的购物去向，顾客仍看见购买按钮。手机商品页的主标题、价格和选码区位于图库下方。

### Requirements

| 范围 | 买家或商家应能完成的事 |
|---|---|
| R1. 地址 | 从店铺配送范围选国家，输入实际省州；运费估算只复用买家填过的地址信息。 |
| R2. 调价 | 看清哪件商品从多少钱变成多少钱，确认当前价格或移除商品，继续购买。 |
| R3. 核对商品 | 在购物车和结账摘要认出商品、颜色和尺码，点回对应商品详情。 |
| R4. 结账输入 | 每个公开入口和字段都能完成它所承诺的操作。 |
| R5. 首页活动 | 商家可制作有去向的购物活动，也可制作没有价格和按钮的品牌海报。 |
| R6. 品牌 | 商家和买家在同一配置下看到相同的标志或店名。 |
| R7. 商品资料 | 有权限的商家从当前预览打开正确的商品资料，回来继续装修。 |
| R8. 商品系列 | 买家可按可售尺码、颜色找货，按价格排序。 |
| R9. 手机详情 | 买家在首屏看懂商品和价格，在选码处找到已有的规格资料。 |

**范围边界。** 优先恢复游客下单。账户体系、优惠券引擎、配送备注履约系统、独立 Decor 运行时和生产发布各自需要另行立项。本次验证止于测试支付交接。

---

## Planning Contract

### 实现依据

- KTD1. 交易服务决定能否结账。目录发布版本提供路由、商品图片与规格标签。购物车展示用稳定的变体 ID 关联两者，购物车金额、数量及可结账状态始终取服务响应。适用于 R1–R3、R8。
- KTD2. 沿用编辑器和公开店面已有的 Vue 组件及商品资料表单。主题包新增设置或改变必填规则时，走已有版本注册与草稿升级机制，旧快照继续用对应读取器。适用于 R5–R7。
- KTD3. 现有 10 张截图用于复现和比较。缺少完整状态的前图在修改对应功能前补拍。每项具体取景见下文，统一交付方式见 Verification Contract。

### 数据流

| 用户操作 | 权威数据及写入边界 |
|---|---|
| 购物车估算运费 | 买家选目的地 → 报价逻辑按购物车、配送国家和运送方式计算 → 仅显示估算结果。 |
| 结账选配送 | 买家输入正式地址 → 服务端校验并重新报价 → 买家确认配送方式 → 现有结账会话。 |
| 确认调价 | 服务返回待确认项目 → 显示旧价与新价 → 买家确认本次看到的调整 → 按最新购物车恢复操作。 |
| 商家装修 | 资源 ID 和草稿设置 → 同一主题展示规则 → 私有预览与本地公开构建用同一组数据核对。 |

### 实施取舍

没有真实处理方的登录、优惠码和备注，本期采用从正式交易界面移除的方案。省州优先使用已有组件可支持的文本输入和国家对应标签，覆盖真实值；无需引入全球行政区数据库。手机选码处优先复用商家已发布的规格。

---

## Implementation Units

以下源码路径以仓库为根。店面页面组件均在 `apps/storefront/app/themes/fashion-store/components/pages/`，下文以文件名标识。截图编号指向 Goal Capsule 的核查图集。

### U1. 配送范围、真实地址与运费估算（R1）

- **改动位置。** `FashionStoreCartPage.vue`、`FashionStoreCheckoutPage.vue` 和 `apps/storefront/app/features/checkout/address.vue` 中的主地址、备用地址及估算入口。发布目录 V3 的 `commerce.shippingMethods[].countryCodes` 已来自启用国家、运送方式和区域的交集，优先复用。报价时由 `apps/api/src/cart/service.ts` 复核当前配置、币种、购物车重量和金额。旧输入缺少配送资料时显示可恢复的不可用状态。前端取不到国家时不得默认可寄美国。
- **地址写入。** 将只需要目的地的估算与现有 `PUT /cart/shipping` 正式地址写入分开。复用后端报价函数，估算不改已存姓名、街道、选定方式或订单金额，展示为预估。调整 `packages/contracts/src/cart.ts`、`apps/api/src/http/app.ts`、店面购物车适配器和店面代理路由清单 `apps/storefront/worker/preview-access.ts`。结账只从经顾客填写的地址回填姓名与街道。对旧购物车中符合既有占位组合的地址，保留城市、国家、邮编，要求买家重新填写姓名、街道，不批量改写历史数据。
- **验收。** ① 启用 US、CA，可填 Oregon 和 Ontario；改选 CA 后原美国州不作为有效省份。仅启用 CA 时主地址、备用地址及购物车估算都只提供 CA。② 只估算 Austin / 78701 之后，姓名和街道保持空白；已有完整地址再估算另一个目的地，原地址仍完整。③ 退回购物车、重新进入结账仍可填写或修改；无配送方式或国家在发布后被停用时，不能用旧报价继续，指出应更改目的地。④ 由 API 集成测试验证估算前后持久化地址，覆盖一次成功的完整地址报价。
- **验证与截图。** 扩展 `apps/api/test/cart/cart.test.ts`、`apps/storefront/e2e/fashion-store-live-commerce.spec.ts`。对照 05、06、10。分别交付“加拿大与省份”和“估算后第一次进入结账”两组同状态图，附国家选项、报价及回填字段的断言。

### U2. 买家可确认调价并继续结账（R2）

- **改动位置。** `apps/storefront/app/StorefrontExperience.vue`、`app/theme-engine/cart-state.ts`（位于店面）、`FashionStoreCartPage.vue`。接通 `useGuestCart().acknowledge` 与已有 `/cart/adjustments/acknowledge`。保留调整标识、变体和是否须确认。API 在 `apps/api/src/cart/service.ts` 生成带币种的结构化新旧金额，在 `packages/contracts/src/cart.ts` 向后兼容新增字段；现存调整缺旧金额时，仅展示可核实的当前金额。不要解析英文提示取价格。
- **验收。** ① 衬衫 $60 → $65，商品行显示两项格式化价格，可接受或移除；接受后金额为 $65，服务返回可结账才恢复入口。② 确认请求失败，仍可重试；有其他缺货项时仍说明原因。③ 显示 $65 后同一变体又调到 $70，过期的确认不能代替买家接受 $70。现有 key 只含变体 ID；确认需校验买家所见报价，旧客户端或旧待确认记录按保守方式刷新。移除行后对应调整消失。
- **验证与截图。** 复用 `apps/api/test/cart/cart.test.ts`、`apps/storefront/tests/cart.test.ts` 和正式主题浏览器用例。对照 04，交付同一件商品的“待确认”前后图，并补一张“接受后可结账”的结果图。键盘可完成确认。

### U3. 购物车和结账摘要回到正确商品（R3）

- **改动位置。** 在店面 `StorefrontExperience.vue` 与主题展示层复用当前发布目录，按 `variantId` 找所属商品、规范 URL、图和已选规格。`FashionStoreCartPage.vue` 与 `FashionStoreCheckoutPage.vue` 共用此匹配结果。优先使用所选变体的可用图片，再取该商品首图。
- **验收。** 将 Textured sweater（Blue / M）与 Relaxed corduroy shirt（Green / XL）同时放入购物车。两页均按行显示对应图片和已选规格，四个商品名链接实点后各自抵达正确详情。变体已下架或无法匹配时显示购物车已有名称和规格，仍能移除，绝不回退到另一商品。属性名称按数据展示，单规格商品不出现空的颜色或尺码。
- **验证与截图。** 扩展 `apps/storefront/tests/fashion-store-cart.test.ts` 及正式主题浏览器用例。04、10 只含单行，实施前补拍双商品的购物车和结账摘要；前后各附“点击的商品名 → 实际 URL → 详情标题”。

### U4. 收起无效交易入口和不落单的字段（R4）

- **改动位置。** 在上述购物车和结账组件中，移除正式模式下无效果的“Update cart”、优惠码、返回客户登录及未随订单提交的公司名、配送备注；保留已经即时生效的数量调整、游客邮箱、必要收货字段及真实付款流程。用当前店铺数据的装修预览与公开页一致。历史演示数据单独验证。
- **验收。** 正式购物车和结账页的鼠标、键盘路径均无上述无效控件；增减数量会刷新行金额，正常游客仍可用真实地址和配送方式进入测试托管支付。订单确认前仍能看到应付金额和条款。
- **验证与截图。** `apps/storefront/tests/fashion-store-checkout.test.ts`、正式主题浏览器用例。对照 05、07；补拍购物车操作区和结账的公司名、订单备注区域，两页分别保留相同位置的精简前后图。

### U5. 首页活动的按钮、价格与去向一致（R5）

- **改动位置。** 主题 `components/sections/FashionStoreHeroSection.vue`、`components/FashionStoreDecorHero.vue`、`contracts/block-destinations.ts`、`authoring/package.ts` 与后台 `apps/admin/src/pages/storefront/theme-editor/settings-inspector.tsx`。有有效目标才渲染购物链接。目标可指向已发布的商品或系列，旧系列引用继续工作。未填价格可按当前币种取关联商品或系列的有效发布价起算；没有可靠金额则隐藏整行。保留商家已有的手工活动价，让其在编辑器中可辨认、可清除。新主题包允许纯海报留空价格及去向。
- **验收。** ① 无去向、无价的海报只显示图和标题，键盘不会停在假按钮上。② 绑定两个不同价格的商品组成的系列，预览与公开页显示同一个最低有效价，点击打开该系列。改绑商品后打开对应详情。③ 目标下架时不保留失效按钮，字段旁说明如何换目标；旧草稿升级后保留原链接和明确填写的价格，旧批准快照仍可读取。
- **验证与截图。** `packages/domain/test/storefront-editor-authoring.test.ts`、`apps/storefront/tests/storefront-editor.test.ts`、`tools/verify-storefront-editor-public.ts`。参考 01、08；用相同图片、文案与目标状态分别复拍商家面板、顾客首页，附目标 URL。

### U6. Logo 缺失时预览和公开页显示同一店名（R6）

- **改动位置。** 主题 `components/shared/FashionStoreHeader.vue`、`components/shared/FashionStoreFooter.vue` 中的 Logo 回退规则。正式模式与实时装修预览共用店铺标志、店名和可见性设置。
- **验收。** 用同一店名、同一配置验证无 Logo、有 Logo、隐藏标志三种状态。无 Logo 时对照桌面与手机页眉、页脚，均不出现演示品牌 Lifestyle；有 Logo 时已有标志和链接可访问名称正确；商家隐藏标志时保持隐藏。
- **验证与截图。** `apps/storefront/tests/storefront-editor.test.ts` 和本地公开构建。参考 01、03、08，分别保存缺 Logo 时后台预览和公开页的同位置截图，再做前后对照。

### U7. 从装修页打开当前商品资料（R7）

- **改动位置。** 在后台 `apps/admin/src/pages/storefront/theme-editor/settings-inspector.tsx` 复用页面、文章已有的资源编辑链接，用当前预览对象的稳定 ID 打开现有商品表单。沿用表单的 `catalog.read` 和 `catalog.write` 判断，在新标签中编辑，保留原装修标签的草稿与预览对象。
- **验收。** 从商品 A 切到 B 后，“编辑此商品”打开 B。返回时原设备视图、当前商品和未保存装修仍在。缺少写权限或未选定商品时无编辑入口；只保存商品草稿时，使用既有发布目录的预览仍显示原资料。按现有流程发布该商品资料后，用包含这次修改的目录版本预览，可看到新值。价格、库存和描述继续由商品后台维护。
- **验证与截图。** `apps/admin/src/pages/storefront/theme-editor/settings-inspector.test.tsx`、`apps/admin/src/pages/storefront/theme-editor-page.browser.test.tsx`。对照 09，交付相同商品的面板前后图，并保留打开后的目标商品名与 ID。

### U8. 系列页按可售规格筛选和价格排序（R8）

- **改动位置。** 店面 `app/theme-engine/composer.ts`、主题 `contracts/catalog-presentation.ts` 和 `FashionStoreShopPage.vue` 的正式商品列表。货品范围与选项来自已发布集合；金额、价格有效性和可售数量沿用 `apps/api/src/catalog/public.ts` 的实时口径。现有实时查询按单品读取，在需要按可售规格筛选或按价格排序时，为当前集合和币种批量获取最小变体摘要，限制批量范围，复用同一份结果，避免每张商品卡发一次请求。商品多于单批上限也应得到完整结果。
- **验收。** ① 只有 XL 有货的商品不出现在 M 的结果中。蓝色只有 XL、红色只有 M 的商品不能命中“蓝色 + M”。② 当前币种按结果卡上显示的可售价格升降序排列，同价顺序稳定。③ 无匹配结果可清除筛选。库存核对失败时保留浏览入口，提示这次筛选无法确认并可重试；不把未知显示成售罄。手机可操作筛选、清除与排序。
- **验证与截图。** `apps/api/test/catalog/catalog.test.ts`、`apps/storefront/tests/fashion-store-shop.test.ts`、正式主题浏览器用例。02 是桌面未筛选列表；补同系列手机前图，再交付默认列表与同一“蓝色 + M”购买意图的前后对照，记录预期与实际商品名。

### U9. 手机商品详情先提供购买依据（R9）

- **改动位置。** `FashionStoreProductPage.vue`、必要时调整主题 `integration.css` 与图库布局。把主商品名和当前价移到手机首屏，保留主图、放大和切换。选码旁链接到商家已发布的实际规格；通用规格用“查看规格”，只有明确的尺码内容才能称为“尺码说明”。缺资料不显示入口。正式模式下隐藏不可用的收藏、提问和分享操作。
- **验收。** 在与前图一致的 375 × 812 视口，主商品名、现价和主图不滚动即可识别。买家在选码处可查现有规格，选码后能加购可售变体；缺货时仍有清晰反馈。已有图集键盘操作、主图放大和桌面购买区可用。不存在空规格链接或仅靠颜色判断的选中状态。
- **验证与截图。** `apps/storefront/tests/fashion-store-product.test.ts`、`apps/storefront/e2e/fashion-store-product-content.spec.ts` 及正式主题浏览器用例。对照 03，同款衬衫同图复拍首屏和选码区，桌面做一次针对性回归。

---

## Verification Contract

**自动验证。** 优先运行各 U 标明的现有文件。店面单测从 `apps/storefront` 运行 `bun test tests/<文件名>`；交易接口从 `apps/api` 运行 `bun run test:workers test/cart/cart.test.ts`；后台按改动运行对应 Rstest 单测或浏览器用例。正式购物逻辑以 live 模式验证。后台商品入口按 L2 做定向用例、变更文件质量检查和一次类型检查；若装修共用检查器的行为跨资源改变，按后台 L3 规则覆盖被影响的资源类型。已有 `apps/storefront/playwright.fashion-store-live.config.ts` 使用专门的样例输入，最终再用与编辑器升级后同一版本的本地公开构建核对。若增加批量查询或估算路径，同时覆盖店面代理的请求方法与路径。只展示演示意图的 fixture 模式不能证明真实购物链路。

**组合验收。** 启用加拿大配送的同一测试店铺 → 在手机上按可售规格找到毛衣 → 加购毛衣和衬衫 → 服务端触发一件商品调价 → 买家确认 → 分别从订单行回看对应详情 → 回购物车保留两件商品及已确认金额 → 填写 Ontario 的真实格式测试地址 → 选择运输方式 → 到达测试托管支付交接。另测一个不配送目的地。API 断言核对姓名、街道、商品变体、确认金额与运送方式。支付服务若用模拟响应，交付时标出边界。

**前后图是实施交付物。** 实施者先检查基线图及待改代码版本。可复用的原图保持原位。缺图或输入有变时，在最早会影响该页面的改动前补拍。例如 U1、U3、U4 共用结账页，U3 的双商品摘要和 U4 的表单前图要在 U1 开工前留存。图旁标明基线构建来源；若含未提交改动，留存对应本地构建或输入快照，仅记录提交号不足以复拍。为每组保存相同页面、商品/变体、后台配置、模式、语言、币种、视口、滚动位置和操作时点。变化的数据本身是用例时，在两侧重放同样的调价或下架过程。旧店面截图为 1265 × 712，手机为 375 × 812，编辑器为 1280 × 720；不同宽度的预览和公开页各自配对。使用测试数据，不在截图中放真实地址、订单令牌或支付信息。

- 保存到 `.artifacts/screenshots/<YYYY-MM-DD>-fashion-store-purchase-ux/`。图名包含 U、状态和 `before` / `after`；沿用仓库 `/.artifacts/` 忽略规则。
- 在该目录交付一个可打开的 `index.html`，按 U1–U9 并排展示「优化前｜优化后」，每对注明动作、观察到的差异、实际版本/输入和视口，链接原图。U1、U2、U3 优先展示。原生下拉、真实 URL、后端持久化和确认结果另外附对应断言；单张图片无法证明这些行为。
- 检查实际渲染及改动过的用户可见字符串。验收记录至少举出一项删减（如无处理方的“Apply”）和一项必要保留（如买家需要接受的新价格）。图集为每个项目保留稳定的页内位置。最后在交付消息中给出可点击的对比图集和前三项直达链接。

---

## Definition of Done

U1–U9 各自通过所列行为验收。组合流程在本地测试环境到达支付交接，记录实际执行边界。所有有界面变化的项都有同条件前后图，并已逐对打开检查。首次交付含完整图集、回归结果及仍未验证的条件；交付后才将本独立计划检查点更新为完成。
