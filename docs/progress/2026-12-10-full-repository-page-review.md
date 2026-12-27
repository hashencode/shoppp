# Shoppp 逐页代码审查

基线 `80e741389b6667bfe18af71b7dca55c2ce42c608`，2026-12-10。沿用当前检出目录和首轮记录。下文按商家或顾客能进入的业务页面计数。实现分支、生成的具体商品、跳转地址和机器接口另有明细。 [首轮 50 项发现](../../docs/progress/2026-12-10-full-repository-code-review.md) · [首轮逐文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv)

## 覆盖结果

| 页面范围                       | 页面数 | 原有证据已充分 | 本轮补齐 | 仍缺源码证据 |
| ------------------------------ | -----: | -------------: | -------: | -----------: |
| 后台常规路由                   |     36 |             16 |       20 |            0 |
| 后台权限拒绝界面               |      1 |              1 |        0 |            0 |
| 商家主题编辑器的独立 Nuxt 画布 |      1 |              0 |        1 |            0 |
| 顾客业务页面                   |     18 |              1 |       17 |            0 |
| 顾客 404 恢复页                |      1 |              0 |        1 |            0 |
| **总计**                       |     57 |             18 |       39 |            0 |

原有证据充分，指首轮已经把该页面的重要行为与实现或具名断言对上。一个页面有多种实际实现时，只有所有分支都满足才计入。本轮补齐针对代码证据。各页面的浏览器、组件、服务函数及未验证事项分别列出。57 个页面展开为 80 个页面与实现分支记录，其中 21 个原已充分、59 个本轮补齐。

后台路由配置有 33 条，包括未挂载的通配 404。运行路由取其余 32 条，导航按权限最多展示其中 22 条，另有登录、激活与密码恢复的 4 条公开路由。配置和认证路由直接引用 36 个不同的 pages 文件，其中 1 个 NotFoundPage 未挂载。内容页与文章列表由同一文件导出两个入口。实际注册的 36 条按路由计。403 即地呈现另计一页。编辑器旧网址、站点根路径、未知地址和配置损坏的诊断界面见附录。 [routes.config.ts L42](../../apps/admin/src/routes/routes.config.ts#L42) · [router.tsx L90](../../apps/admin/src/routes/router.tsx#L90) · [router.tsx L103](../../apps/admin/src/routes/router.tsx#L103) · [router.tsx L145](../../apps/admin/src/routes/router.tsx#L145) · [app-shell.tsx L109](../../apps/admin/src/shared/layout/app-shell.tsx#L109)

店面以 9 个 Nuxt 页面、主题注册表及预渲染清单为起点。无快照、默认 V2、旧版组件、演示内容与冻结商家目录有不同逻辑时逐个核对，合计 42 个实现分支。三个商店侧栏布局属于同一选购页。系列索引与系列商品列表为不同页面。动态 slug、订单令牌、静态壳、旧链接和尾斜线归到对应业务入口。私有预览复用顾客页面。API 和共享包沿各页的调用核对。6 组 SEO、转发、授权和发布接口列在附录。 [StorefrontExperience.vue L389](../../apps/storefront/app/StorefrontExperience.vue#L389) · [page-contracts.ts L42](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L42) · [resolve-prerender-routes.ts L24](../../apps/storefront/scripts/resolve-prerender-routes.ts#L24) · [nuxt.config.ts L60](../../apps/storefront/editor/nuxt.config.ts#L60)

## 修复优先级

**原有问题。** 先修 R06 后台会话和报表下载被静态首页接管。资金链路优先 R01、R09 的退款状态，以及 R02、R07 的已收款无订单。随后修正 R35 的币种展示、R03 的结账国家和 R04 的重试幂等。 [R06](../../docs/progress/2026-12-10-full-repository-code-review.md#L25) · [R01](../../docs/progress/2026-12-10-full-repository-code-review.md#L39) · [R02](../../docs/progress/2026-12-10-full-repository-code-review.md#L43) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)

**本轮新增 11 项，P1 1 项、P2 10 项。** 优先修 R51，使支付状态与顾客实际返回的那笔交易对应，再处理影响运费、经营配置和草稿的数据保存问题。R16 在 FAQ 中发现同一类未经配置的退货承诺，仍用原编号。

### R51 · P1 · 较早的支付回跳会显示另一笔订单

同一标签先后发起 A、B 两笔结账时，B 会覆盖 A 在浏览器中保存的凭据。本地对照固定 A 的返回 URL，模拟 A 未支付、B 已支付，仅将同标签保存的测试凭据从 A 改为 B，实际页面从付款未完成变为付款成功并列出 B 的订单号。回跳页只用最新保存的凭据查订单。将凭据按支付会话或 attempt 关联，无法匹配时显示恢复入口。 证据来自本地 Chromium、真实页面、模拟订单 API。 [complete.vue L131](../../apps/storefront/app/pages/checkout/complete.vue#L131) · [complete.vue L100](../../apps/storefront/app/pages/checkout/complete.vue#L100) · [session.ts L32](../../apps/storefront/app/features/checkout/session.ts#L32)

### R52 · P2 · 旧配送区表单会覆盖已经保存的运费

两人打开同一配送区。A 把运费从 500 改为 623，B 只改区名并保存。真实服务最终把运费写回 500。配送区与配送方式应共用版本条件，过期写入提示重读。R26、R36 分别是重试和参数上限。 证据来自完整迁移的内存数据库、真实保存函数。 [shipping-settings-page.tsx L286](../../apps/admin/src/pages/settings/shipping-settings-page.tsx#L286) · [settings.ts L159](../../apps/api/src/shipping/settings.ts#L159) · [settings.ts L171](../../apps/api/src/shipping/settings.ts#L171)

### R53 · P2 · 后保存的经营设置会撤销他人改动

A 把订单号前缀从 ORD 改为 NEW，B 从旧表单只改库存预留时长，最终前缀回到 ORD。更新需携带版本或逐个应用确实修改的字段。 证据来自完整迁移的内存数据库、真实保存函数。 [launch-settings-page.tsx L225](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L225) · [api.ts L160](../../apps/admin/src/services/platform/api.ts#L160) · [launch-configuration.ts L280](../../apps/api/src/settings/launch-configuration.ts#L280)

### R54 · P2 · 重试新建设计会生成第二份草稿

第一次已写库但响应丢失，原对话框可以再次提交，客户端为同一表单生成新幂等键。真实服务对同名、同预设产生两个不同草稿 ID。应按本次创建意图复用操作键。R24 是复制现有草稿。 证据来自前端代码和真实建草稿函数、内存数据库。 [api.ts L433](../../apps/admin/src/services/storefront/api.ts#L433) · [themes-page.tsx L370](../../apps/admin/src/pages/storefront/themes-page.tsx#L370) · [service.ts L930](../../apps/api/src/storefront-experience/service.ts#L930)

### R55 · P2 · 已归档商品仍有可提交的发布按钮

列表对所有非 published 商品给出发布操作，而服务端只接受 draft 或 scheduled。归档商品输入理由并确认一定得到 409。应按服务端允许状态决定是否显示动作。 证据来自列表、表单及服务端状态条件静态对照。 [catalog-list-page.tsx L311](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L311) · [releases.ts L214](../../apps/api/src/publishing/releases.ts#L214)

### R56 · P2 · 关于页面向顾客展示了另一家商号

使用真实 live 渲染路径生成的 Shoppp 示例商家页面，默认消息被替换为 Northline Apparel Studio 及其材质承诺。应展示该商家发布的资料，缺失时保留中性空态。 证据来自本地 live 构建 HTML。 [FashionStoreContentState.vue L50](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue#L50)

### R57 · P2 · 私有预览的订单详情不能直接打开或刷新

预览生成付款结果页但不生成订单 HTML 壳，私有工件分派也不执行公开 Worker 的订单重写。因此即使合法订单 API 可用，顾客打开订单链接仍得到 404。应在预览的合法订单流程生成并复用同一静态壳。 证据来自生成目录和路由分派对照。 [resolve-prerender-routes.ts L6](../../apps/storefront/scripts/resolve-prerender-routes.ts#L6) · [preview-access.ts L701](../../apps/storefront/worker/preview-access.ts#L701) · [\[token\].vue L51](../../apps/storefront/app/pages/orders/%5Btoken%5D.vue#L51)

### R58 · P2 · 私有预览显示无法提交的商品评价表单

商品页对顾客展示可提交的表单，但该预览的交易代理不支持提交评价。重试仍然失败。按预览能力隐藏或禁用该操作并解释状态。 证据来自已生成的商品页和合法预览动作契约静态对照。 [StorefrontProductPageV2.vue L677](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontProductPageV2.vue#L677) · [preview-access.ts L384](../../apps/storefront/worker/preview-access.ts#L384)

### R59 · P2 · 从托管支付站点返回私有预览时首个导航会被拒绝

staging 把支付结果回跳到受保护的预览主机，该入口依赖 SameSite=Strict 会话 cookie。正常跨站返回的首次导航没有此 cookie，不能加载付款结果。应提供绑定本次交易的返回或重连流程，保留预览访问控制。 证据来自源码、环境配置和浏览器 Cookie 规范。 [preview-access.ts L622](../../apps/storefront/worker/preview-access.ts#L622) · [preview-access.ts L658](../../apps/storefront/worker/preview-access.ts#L658) · [wrangler.jsonc L148](../../apps/api/wrangler.jsonc#L148) · [MDN 的 SameSite 说明](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Set-Cookie#samesitesamesite-value)

### R60 · P2 · 已发布的内容页及文章未写入站点地图

本地样本生成了 4 个 CMS 页面和 1 篇文章的 HTML，页面站点地图只列首页和 7 个政策。应将冻结目录中允许索引的已发布页面及文章纳入，并验证与生成路由一致。 证据来自实际生成的 HTML、XML 与生成器对照。 [prepare-release.ts L244](../../apps/storefront/scripts/prepare-release.ts#L244) · [routes.ts L72](../../apps/storefront/app/theme-engine/routes.ts#L72)

### R61 · P2 · 直接打开旧版主题时仍套用 V2 的全局样式

在 live 工件直达 9 个带 legacy=1 的入口，浏览器都挂载了旧组件，body 仍保留服务端的 V2 标识。以 /shop 为例，已有页面的 --paper 是白色，移除残留标识后同一 CSS 计算值恢复为 #f6f3ec。应在客户端显式同步壳的模式，并将旧组件和页面壳一起验证。 证据来自本地 Chromium，9 个路径对照。 [StorefrontExperience.vue L327](../../apps/storefront/app/StorefrontExperience.vue#L327) · [StorefrontExperience.vue L334](../../apps/storefront/app/StorefrontExperience.vue#L334) · [critical.css L77](../../apps/storefront/app/themes/fashion-store/critical.css#L77)

## 已运行的验证与剩余缺口

- **后台。** 在项目已有 Rstest/jsdom 环境为 26 个常规页面各运行 1 个具名组件用例，26 项通过。另对首轮 3 个超时用例使用固定 Bun、单 Worker 和原 10 秒限制复查，商品保存仍保留 12 个变体及 6 个媒体、无写权时隐藏集合操作这两项通过。集合列表创建、编辑及查看抽屉的组合用例完成 12 项断言后仍超时。这个运行缺口归到 1 个页面，原因尚未确认。此前整套 Admin 单测的其他超时仍以首轮报告为准。
- **顾客店面。** 用固定 Bun 1.3.5 从当前 HEAD 导出 Storefront 构建输入到本机临时目录，复用当前 checkout 的依赖与共享包，未创建 Git worktree。分别生成无快照的基础店面、使用演示内容的主题预览和使用冻结商家目录的 live 主题预览。无网络业务依赖的本机 Chromium 依次打开其 18、16、33 个正常 HTML 和各自的 404，共 70 次。67 次正常加载均找到页面标题，3 个 404 均显示恢复页。HTTP 404 由本地测试服务器提供。真实 Worker 的分派另见对应代码。9 个 legacy 查询另检查过旧组件实际挂载。
- **商家编辑器画布。** 本机 Chromium 使用真实 iframe 工件、仓内商店 fixture 和正常同源消息完成初始化及标题更新，未向交易 API 写入。支付回跳另以可控的两笔订单数据验证 R51。首轮模拟收款/退款、后台资产路由证据继续有效。
- **证据边界。** 0 个页面仍缺关键业务源码证据。浏览器静态首屏、jsdom 单项或内存数据库对照均只代表所列行为。整套后台登录后的真人操作、每一种购物变体的完整交互、真实托管支付和受保护环境发布均未在本轮逐页执行。会话和授权问题按防御性源码列证。本地另做过通用浏览器 Cookie 的同站/跨站行为对照，没有使用实际账号。

## 后台逐页清单

### A01 · `/dashboard`

侧栏入口，路由门槛为已登录。[路由声明](../../apps/admin/src/routes/routes.config.ts#L44) · [DashboardPage](../../apps/admin/src/pages/dashboard/dashboard-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“状态恢复、配置冲突与分页”。同页 dashboard.test 的原记录已经对上币种、财务读取失败、流量独立查询及断言定位。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L157) · [首轮关联记录 L160](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L160) · [R12](../../docs/progress/2026-12-10-full-repository-code-review.md#L82) · [R27](../../docs/progress/2026-12-10-full-repository-code-review.md#L97)
- **本轮源码。** 登录即可进入。设置摘要和报表分别由 settings.read、reporting.read 控制。币种未取得前延后营收与商品销售查询，流量独立发起。按 query 与 attempt 丢弃旧结果，切换日期/币种后按新条件钻取明细。 [routes.config.ts L45](../../apps/admin/src/routes/routes.config.ts#L45) · [dashboard-page.tsx L219](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L219) · [dashboard-page.tsx L232](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L232) · [dashboard-page.tsx L87](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L87) · [dashboard-page.tsx L256](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L256) · [dashboard-page.tsx L266](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L266) · [dashboard-page.tsx L279](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L279) · [dashboard-page.tsx L545](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L545) · [api.ts L24](../../apps/admin/src/services/reporting/api.ts#L24) · [dashboard.test.tsx L183](../../apps/admin/src/pages/dashboard/dashboard.test.tsx#L183)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 Commerce dashboard > recovers a failed store currency without issuing speculative financial queries (533ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 已有 R12、R27 涉及流量来源和归因

### A02 · `/welcome`

直链或页内入口，路由门槛为已登录。[路由声明](../../apps/admin/src/routes/routes.config.ts#L60) · [WelcomePage](../../apps/admin/src/pages/home/welcome-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原 welcome-page.test 覆盖开店步骤和目标，setup-guide.spec 指明目标失败重试后链接可见。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L167) · [首轮关联记录 L166](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L166) · [首轮关联记录 L66](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L66)
- **本轮源码。** 登录即可访问。所有人读取服务端筛选的目的地，只有 settings.read 才取完成度。allSettled 分别处理检查结果与可用编辑器，失权显示限制，重进页面主动取消旧读取。 [routes.config.ts L61](../../apps/admin/src/routes/routes.config.ts#L61) · [welcome-page.tsx L251](../../apps/admin/src/pages/home/welcome-page.tsx#L251) · [welcome-page.tsx L266](../../apps/admin/src/pages/home/welcome-page.tsx#L266) · [welcome-page.tsx L275](../../apps/admin/src/pages/home/welcome-page.tsx#L275) · [welcome-page.tsx L290](../../apps/admin/src/pages/home/welcome-page.tsx#L290) · [welcome-page.tsx L303](../../apps/admin/src/pages/home/welcome-page.tsx#L303) · [welcome-page.tsx L314](../../apps/admin/src/pages/home/welcome-page.tsx#L314) · [welcome-page.tsx L385](../../apps/admin/src/pages/home/welcome-page.tsx#L385) · [api.ts L25](../../apps/admin/src/services/platform/api.ts#L25) · [welcome-page.test.tsx L129](../../apps/admin/src/pages/home/welcome-page.test.tsx#L129) · [setup-guide.spec.ts L127](../../apps/admin/e2e/setup-guide.spec.ts#L127)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 WelcomePage setup guide > should expose a retryable error without stale destinations (332ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A03 · `/orders`

侧栏入口，路由门槛为`orders.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L72) · [OrderListPage](../../apps/admin/src/pages/orders/order-list-page.tsx)。

- **原有证据不足。** 原清单笼统记为订单操作与库存调整。原单测依据只落到读失败、重试与空态，未对应本页的筛选提交、分页与订单引用。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L190)
- **本轮源码。** 从列表表单核到支付、履约筛选和暂存/提交分离。查询默认每页 20 条，上限 100，点击订单以编码后的 publicReference 打开详情，并保留设置指南来源。核对服务端查询和现有分页、过滤断言。 [routes.config.ts L82](../../apps/admin/src/routes/routes.config.ts#L82) · [order-list-page.tsx L63](../../apps/admin/src/pages/orders/order-list-page.tsx#L63) · [order-list-page.tsx L111](../../apps/admin/src/pages/orders/order-list-page.tsx#L111) · [order-list-page.tsx L133](../../apps/admin/src/pages/orders/order-list-page.tsx#L133) · [api.ts L20](../../apps/admin/src/services/orders/api.ts#L20) · [queries.ts L61](../../apps/api/src/orders/queries.ts#L61) · [order-list-page.test.tsx L130](../../apps/admin/src/pages/orders/order-list-page.test.tsx#L130) · [order-list-page.test.tsx L170](../../apps/admin/src/pages/orders/order-list-page.test.tsx#L170)
- **运行证据。** 上轮后台 jsdom 全套执行，该页的单测文件不在失败清单。本轮核对源码与断言，未重跑该页或启动浏览器。
- **发现或待核实项。** 无新增

### A04 · `/orders/:reference`

直链或页内入口，路由门槛为`orders.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L88) · [OrderDetailPage](../../apps/admin/src/pages/orders/order-detail.tsx)。

- **原有证据充分。** 原报告商家履约一节具体核过授权、退款金额单位、幂等与服务端履约状态。原单测记录了临时读取失败保留快照、撤权清空，退款故障有独立本地对照。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L187) · [R01](../../docs/progress/2026-12-10-full-repository-code-review.md#L39) · [R05](../../docs/progress/2026-12-10-full-repository-code-review.md#L57) · [R09](../../docs/progress/2026-12-10-full-repository-code-review.md#L79)
- **本轮源码。** 以 reference 重新挂载状态，检查过期响应、临时读失败及无权限时的动作显示。核对履约、退款请求的权限、退款余额/货币精度和相同操作输入的幂等键恢复。向后追到服务端退款余额占用及等待支付方确认的状态。 [routes.config.ts L97](../../apps/admin/src/routes/routes.config.ts#L97) · [order-detail.tsx L58](../../apps/admin/src/pages/orders/order-detail.tsx#L58) · [order-detail.tsx L84](../../apps/admin/src/pages/orders/order-detail.tsx#L84) · [order-detail.tsx L155](../../apps/admin/src/pages/orders/order-detail.tsx#L155) · [order-detail.tsx L191](../../apps/admin/src/pages/orders/order-detail.tsx#L191) · [api.ts L20](../../apps/admin/src/services/orders/api.ts#L20) · [app.ts L3386](../../apps/api/src/http/app.ts#L3386) · [app.ts L3403](../../apps/api/src/http/app.ts#L3403) · [service.ts L199](../../apps/api/src/refunds/service.ts#L199) · [service.ts L229](../../apps/api/src/refunds/service.ts#L229) · [order-detail.test.tsx L204](../../apps/admin/src/pages/orders/order-detail.test.tsx#L204) · [order-detail.test.tsx L228](../../apps/admin/src/pages/orders/order-detail.test.tsx#L228) · [order-detail.test.tsx L258](../../apps/admin/src/pages/orders/order-detail.test.tsx#L258)
- **运行证据。** 上轮后台 jsdom 全套未列此文件为失败。上轮另用本地数据库和模拟支付方验证 R01、R09。本轮未进行真实支付、浏览器退款或重复退款操作。
- **发现或待核实项。** 已有 R01、R09 涉及退款账本。R05 属于该页的外部履约验收脚本。

### A05 · `/fulfillment`

侧栏入口，路由门槛为`orders.fulfill`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L103) · [FulfillmentPage](../../apps/admin/src/pages/fulfillment/fulfillment-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“订单操作、库存调整和失败重试”。原同页测试明确第 2 页读失败后同页重试，覆盖了清单所列订单队列的主要读操作。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L163) · [首轮关联记录 L162](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L162)
- **本轮源码。** 路由需 orders.fulfill，页面再检查 orders.read 后才读订单。搜索和状态分页都携带 queue=fulfillment，详情链接携带来源。列表读失败走共享重试。此页无订单写操作。 [routes.config.ts L104](../../apps/admin/src/routes/routes.config.ts#L104) · [fulfillment-page.tsx L30](../../apps/admin/src/pages/fulfillment/fulfillment-page.tsx#L30) · [fulfillment-page.tsx L46](../../apps/admin/src/pages/fulfillment/fulfillment-page.tsx#L46) · [fulfillment-page.tsx L86](../../apps/admin/src/pages/fulfillment/fulfillment-page.tsx#L86) · [fulfillment-page.tsx L93](../../apps/admin/src/pages/fulfillment/fulfillment-page.tsx#L93) · [fulfillment-page.tsx L123](../../apps/admin/src/pages/fulfillment/fulfillment-page.tsx#L123) · [routes.config.ts L107](../../apps/admin/src/routes/routes.config.ts#L107) · [api.ts L20](../../apps/admin/src/services/orders/api.ts#L20) · [fulfillment-page.test.tsx L126](../../apps/admin/src/pages/fulfillment/fulfillment-page.test.tsx#L126)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 FulfillmentPage > retains the current queue page on refresh failure and retries that same request (909ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A06 · `/catalog/products`

侧栏入口，路由门槛为`catalog.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L119) · [CatalogListPage](../../apps/admin/src/pages/catalog/catalog-list-page.tsx)。

- **原有证据不足。** 原清单记了商品查询及返回列表。原测试抽查缩略图失败和只读按钮显隐，未将各商品状态的可发布性与后端规则相对照。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L127)
- **本轮源码。** 核对查询、只读和写入权限、查看/编辑路由及发布提交的原因和当前版本。检查列表允许的每种状态与服务端状态机，发现归档商品仍有发布动作。 [routes.config.ts L129](../../apps/admin/src/routes/routes.config.ts#L129) · [catalog-list-page.tsx L43](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L43) · [catalog-list-page.tsx L77](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L77) · [catalog-list-page.tsx L144](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L144) · [catalog-list-page.tsx L169](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L169) · [catalog-list-page.tsx L295](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L295) · [catalog-list-page.tsx L311](../../apps/admin/src/pages/catalog/catalog-list-page.tsx#L311) · [api.ts L478](../../apps/admin/src/services/catalog/api.ts#L478) · [releases.ts L214](../../apps/api/src/publishing/releases.ts#L214) · [catalog-form-page.tsx L217](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L217) · [catalog-list-page.test.tsx L107](../../apps/admin/src/pages/catalog/catalog-list-page.test.tsx#L107)
- **运行证据。** 上轮后台 jsdom 全套执行，该页的单测文件不在失败清单。本轮核对源码与断言，未重跑该页或启动浏览器。
- **发现或待核实项。** 新增 P2，有发布权的商家在归档商品行能看到并提交发布操作，后端仅接受 draft/scheduled，实际请求必被 409 拒绝。关联 R55。

### A07 · `/catalog/products/form`

直链或页内入口，路由门槛为`catalog.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L135) · [CatalogFormPage](../../apps/admin/src/pages/catalog/catalog-form-page.tsx)。

- **原有证据不足。** 原记录覆盖草稿读写、图片同步、版本锁和选项失败重试，且 R22 已定位慢上传。原记录没有逐项串起新增/修改/只读与已发布修订分支，原全套有多变体用例超时。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L125) · [R22](../../docs/progress/2026-12-10-full-repository-code-review.md#L92)
- **本轮源码。** 追踪新增、修改、只读和归档模式的权限，核对首次取数及商品版本如何在选项、展示信息、媒体与主表保存之间传递。已发布商品走独立修订组件，按当前修订/商品版本暂存，再预览、提交，失败重试沿用同一意图的发布键。读取旧变体时保留已有 SKU 和各价格，检查保存前待上传项。 [routes.config.ts L144](../../apps/admin/src/routes/routes.config.ts#L144) · [catalog-form-page.tsx L175](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L175) · [catalog-form-page.tsx L216](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L216) · [catalog-form-page.tsx L320](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L320) · [catalog-form-page.tsx L385](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L385) · [catalog-form-page.tsx L494](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L494) · [catalog-form-page.tsx L757](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L757) · [catalog-form-page.tsx L1208](../../apps/admin/src/pages/catalog/catalog-form-page.tsx#L1208) · [product-draft-fields.tsx L103](../../apps/admin/src/pages/catalog/product-draft-fields.tsx#L103) · [published-product-revision-editor.tsx L253](../../apps/admin/src/pages/catalog/published-product-revision-editor.tsx#L253) · [published-product-revision-editor.tsx L321](../../apps/admin/src/pages/catalog/published-product-revision-editor.tsx#L321) · [products.ts L386](../../apps/api/src/catalog/products.ts#L386) · [published-revisions.ts L101](../../apps/api/src/catalog/published-revisions.ts#L101) · [catalog-form-page.test.tsx L272](../../apps/admin/src/pages/catalog/catalog-form-page.test.tsx#L272) · [catalog-form-page.test.tsx L1615](../../apps/admin/src/pages/catalog/catalog-form-page.test.tsx#L1615)
- **运行证据。** 本轮在 jsdom 单 worker、原 10 秒超时下重跑“preserves every stored variant”通过。用例以编辑模式修改名称后保存，拦截 PUT 并确认仍有 12 个变体、末项价格和 6 项媒体。其余草稿、已发布修订与慢网场景本轮以源码与现有断言核对。
- **发现或待核实项。** 已有 R22 涉及商品媒体的二进制上传超时。

### A08 · `/catalog/collections`

侧栏入口，路由门槛为`catalog.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L150) · [CollectionListPage](../../apps/admin/src/pages/catalog/collection-list-page.tsx)。

- **原有证据不足。** 原清单泛记合集跳转和选择。原抽核了创建、编辑、详情抽屉用例的读次数，但上轮全套该用例未在时限内完成。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L134)
- **本轮源码。** 检查只读和写权限、创建/编辑路由保留来源、点击行查看详情时打开抽屉，以及列表分页。对照服务和两个原超时用例，对权限用例与完整操作用例分别记录本轮的运行结果。 [routes.config.ts L160](../../apps/admin/src/routes/routes.config.ts#L160) · [collection-list-page.tsx L47](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L47) · [collection-list-page.tsx L71](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L71) · [collection-list-page.tsx L96](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L96) · [collection-list-page.tsx L142](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L142) · [collection-list-page.tsx L177](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L177) · [collection-list-page.tsx L189](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L189) · [collection-list-page.tsx L238](../../apps/admin/src/pages/catalog/collection-list-page.tsx#L238) · [collection-navigation.ts L8](../../apps/admin/src/pages/catalog/collection-navigation.ts#L8) · [api.ts L273](../../apps/admin/src/services/catalog/api.ts#L273) · [collections.ts L135](../../apps/api/src/catalog/collections.ts#L135) · [collection-list-page.test.tsx L112](../../apps/admin/src/pages/catalog/collection-list-page.test.tsx#L112) · [collection-list-page.test.tsx L206](../../apps/admin/src/pages/catalog/collection-list-page.test.tsx#L206)
- **运行证据。** 本轮在 jsdom 单 worker、原 10 秒超时下，隐藏写操作用例通过。创建/编辑/抽屉组合用例完成 12 个断言后仍在 10 秒超时，记录时长 11.335 秒。未跑真实浏览器。
- **发现或待核实项。** 测试证据仍有缺口，创建、编辑和查看抽屉的组合用例在隔离环境仍超时，尚未据此归为产品缺陷。

### A09 · `/catalog/collections/form`

直链或页内入口，路由门槛为`catalog.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L166) · [CollectionFormPage](../../apps/admin/src/pages/catalog/collection-form-page.tsx)。

- **原有证据不足。** 原记录提及合集选择、跳转与更新，且已有版本冲突保留输入的具体单测。未交代各状态修改理由、封面、手工成员排序及跨页选品回传。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L132)
- **本轮源码。** 核对新增/编辑/只读的模式和权限，与原状态或目标非草稿时必填理由的判定。保存传递 expectedVersion、封面和有序商品 ID，成功后撤掉选品回传参数。比对后端的并发检查、理由校验及前端留住冲突输入的断言。 [routes.config.ts L175](../../apps/admin/src/routes/routes.config.ts#L175) · [collection-form-page.tsx L79](../../apps/admin/src/pages/catalog/collection-form-page.tsx#L79) · [collection-form-page.tsx L106](../../apps/admin/src/pages/catalog/collection-form-page.tsx#L106) · [collection-form-page.tsx L118](../../apps/admin/src/pages/catalog/collection-form-page.tsx#L118) · [collection-form-page.tsx L273](../../apps/admin/src/pages/catalog/collection-form-page.tsx#L273) · [collection-form-page.tsx L315](../../apps/admin/src/pages/catalog/collection-form-page.tsx#L315) · [collections.ts L432](../../apps/api/src/catalog/collections.ts#L432) · [collections.ts L443](../../apps/api/src/catalog/collections.ts#L443) · [collection-form-page.test.tsx L364](../../apps/admin/src/pages/catalog/collection-form-page.test.tsx#L364) · [collection-form-page.test.tsx L386](../../apps/admin/src/pages/catalog/collection-form-page.test.tsx#L386) · [collection-form-page.test.tsx L436](../../apps/admin/src/pages/catalog/collection-form-page.test.tsx#L436)
- **运行证据。** 上轮后台 jsdom 全套执行，该页的单测文件不在失败清单。本轮核对源码与断言，未重跑该页或启动浏览器。
- **发现或待核实项。** 无新增

### A10 · `/inventory`

侧栏入口，路由门槛为`inventory.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L181) · [InventoryPage](../../apps/admin/src/pages/inventory/inventory-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“订单操作、库存调整和失败重试”。原同页测试条目聚焦分页和只读历史，未关联调整写入的业务操作键及未知结果恢复。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L179) · [首轮关联记录 L181](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L181)
- **本轮源码。** inventory.read 管列表。inventory.adjust 管调整。请求使用 variantId 和 warehouseId。数量校验整数/非零，提交失败保留草稿。未知结果按数量和原因复用同一幂等键，明确的客户端失败允许重新开始。 [routes.config.ts L182](../../apps/admin/src/routes/routes.config.ts#L182) · [inventory-page.tsx L76](../../apps/admin/src/pages/inventory/inventory-page.tsx#L76) · [inventory-page.tsx L299](../../apps/admin/src/pages/inventory/inventory-page.tsx#L299) · [inventory-page.tsx L310](../../apps/admin/src/pages/inventory/inventory-page.tsx#L310) · [inventory-page.tsx L318](../../apps/admin/src/pages/inventory/inventory-page.tsx#L318) · [inventory-page.tsx L333](../../apps/admin/src/pages/inventory/inventory-page.tsx#L333) · [api.ts L61](../../apps/admin/src/services/inventory/api.ts#L61) · [inventory.test.tsx L348](../../apps/admin/src/pages/inventory/inventory.test.tsx#L348)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 InventoryPage > keeps the draft on a lost write response and retries with the same idempotency key (1.55s)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A11 · `/catalog/reviews`

侧栏入口，路由门槛为`reviews.moderate`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L197) · [ReviewModerationPage](../../apps/admin/src/pages/catalog/review-moderation-page.tsx)。

- **原有证据不足。** 原记录复用了商品集合与审核游标的描述，找到分页加载期间不重复刷新的断言，但没有审核决策、并发冲突与撤回重试的直接说明。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L142)
- **本轮源码。** 追踪审核队列的分页游标、正在请求标记与 ID 去重，对每条审核理由和决策提交前的详情复核进行对照。检查通过后从队列移除、他人已处理时清掉过时条目、临时失败保留理由。服务端仅从 pending 转移并写审计。 [routes.config.ts L207](../../apps/admin/src/routes/routes.config.ts#L207) · [review-moderation-page.tsx L60](../../apps/admin/src/pages/catalog/review-moderation-page.tsx#L60) · [review-moderation-page.tsx L85](../../apps/admin/src/pages/catalog/review-moderation-page.tsx#L85) · [review-moderation-page.tsx L132](../../apps/admin/src/pages/catalog/review-moderation-page.tsx#L132) · [review-moderation-page.tsx L252](../../apps/admin/src/pages/catalog/review-moderation-page.tsx#L252) · [api.ts L46](../../apps/admin/src/services/catalog/api.ts#L46) · [reviews.ts L103](../../apps/api/src/catalog/reviews.ts#L103) · [reviews.ts L142](../../apps/api/src/catalog/reviews.ts#L142) · [review-moderation-page.test.tsx L129](../../apps/admin/src/pages/catalog/review-moderation-page.test.tsx#L129) · [review-moderation-page.test.tsx L216](../../apps/admin/src/pages/catalog/review-moderation-page.test.tsx#L216) · [review-moderation-page.test.tsx L252](../../apps/admin/src/pages/catalog/review-moderation-page.test.tsx#L252) · [review-moderation-page.test.tsx L284](../../apps/admin/src/pages/catalog/review-moderation-page.test.tsx#L284)
- **运行证据。** 上轮后台 jsdom 全套执行，该页的单测文件不在失败清单。本轮核对源码与断言，未重跑该页或启动浏览器。
- **发现或待核实项。** 无新增

### A12 · `/content/pages`

侧栏入口，路由门槛为`content.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L213) · [ContentPagesListPage](../../apps/admin/src/pages/content/content-list-page.tsx)。

- **原有证据不足。** 原覆盖清单记了内容合同和版本。共用文件被标记已看，但列明的权限用例实际挂载 ContentArticlesListPage，未具体记录 ContentPagesListPage 的分页/刷新证据。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L154) · [首轮关联记录 L153](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L153)
- **本轮源码。** 路由渲染 ContentPagesListPage，传 page 给共用列表。分页请求指向 /admin/content/pages，页面和文章使用不同刷新频道，同页读/写/发布入口遵循各自权限，可恢复读取失败。 [routes.config.ts L214](../../apps/admin/src/routes/routes.config.ts#L214) · [content-list-page.tsx L59](../../apps/admin/src/pages/content/content-list-page.tsx#L59) · [content-list-page.tsx L85](../../apps/admin/src/pages/content/content-list-page.tsx#L85) · [content-list-page.tsx L143](../../apps/admin/src/pages/content/content-list-page.tsx#L143) · [content-list-page.tsx L156](../../apps/admin/src/pages/content/content-list-page.tsx#L156) · [content-list-page.tsx L217](../../apps/admin/src/pages/content/content-list-page.tsx#L217) · [api.ts L82](../../apps/admin/src/services/content/api.ts#L82) · [content-list-page.tsx L224](../../apps/admin/src/pages/content/content-list-page.tsx#L224) · [content-list-page.test.tsx L216](../../apps/admin/src/pages/content/content-list-page.test.tsx#L216) · [api.ts L22](../../apps/admin/src/services/content/api.ts#L22)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 ContentArticlesListPage > loads a page list and refreshes it only for writes to pages (332ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A13 · `/content/pages/form`

直链或页内入口，路由门槛为`content.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L229) · [PageEditorPage](../../apps/admin/src/pages/content/page-editor-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“逐文件检查短模块的配置、导出与运行行为”。入口本身原先只有短模块通用说明。共享测试记了版本冲突，但没有把该种编辑页和本页输入合同对应起来。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L155) · [首轮关联记录 L152](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L152)
- **本轮源码。** 入口把 page 传给共享编辑器。结构化区块不能为空且经 publishableContentDocumentSchema 校验。读取按代数丢弃旧结果，创建/修改按请求内容复用键，更新带 expectedVersion。发布/归档单独要求 content.publish、确认原因和版本，冲突锁定直到重读。 [routes.config.ts L230](../../apps/admin/src/routes/routes.config.ts#L230) · [page-editor-page.tsx L6](../../apps/admin/src/pages/content/page-editor-page.tsx#L6) · [content-editor-page.tsx L123](../../apps/admin/src/pages/content/content-editor-page.tsx#L123) · [content-editor-page.tsx L151](../../apps/admin/src/pages/content/content-editor-page.tsx#L151) · [content-editor-page.tsx L199](../../apps/admin/src/pages/content/content-editor-page.tsx#L199) · [content-editor-page.tsx L234](../../apps/admin/src/pages/content/content-editor-page.tsx#L234) · [content-editor-page.tsx L315](../../apps/admin/src/pages/content/content-editor-page.tsx#L315) · [content-editor-page.tsx L366](../../apps/admin/src/pages/content/content-editor-page.tsx#L366) · [content-editor-page.tsx L584](../../apps/admin/src/pages/content/content-editor-page.tsx#L584) · [content-editor.test.tsx L161](../../apps/admin/src/pages/content/content-editor.test.tsx#L161)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 Content editor > requires a successful reload after a page conflict even after reset or a failed reload (7.00s)。未执行该页完整浏览器流程。 该用例在上轮全量单测达到 10 秒超时（该文件共 4 项超时）。
- **发现或待核实项。** 无

### A14 · `/content/articles`

侧栏入口，路由门槛为`content.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L242) · [ContentArticlesListPage](../../apps/admin/src/pages/content/content-list-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“内容合同、版本、引用解析与保存冲突”。原同页测试定位了只读操作员仅余查看，清单同时覆盖内容状态和版本。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L154) · [首轮关联记录 L153](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L153)
- **本轮源码。** 同一个文件导出页面与文章两个列表。各自传 kind 分流 API，查询已提交的文本和状态。content.read 路由下按 content.write 和 content.publish 决定编辑或草稿发布入口，发布由只读编辑器中的确认操作完成。 [routes.config.ts L243](../../apps/admin/src/routes/routes.config.ts#L243) · [content-list-page.tsx L59](../../apps/admin/src/pages/content/content-list-page.tsx#L59) · [content-list-page.tsx L85](../../apps/admin/src/pages/content/content-list-page.tsx#L85) · [content-list-page.tsx L143](../../apps/admin/src/pages/content/content-list-page.tsx#L143) · [content-list-page.tsx L156](../../apps/admin/src/pages/content/content-list-page.tsx#L156) · [content-list-page.tsx L217](../../apps/admin/src/pages/content/content-list-page.tsx#L217) · [api.ts L82](../../apps/admin/src/services/content/api.ts#L82) · [content-list-page.test.tsx L85](../../apps/admin/src/pages/content/content-list-page.test.tsx#L85) · [content-list-page.tsx L225](../../apps/admin/src/pages/content/content-list-page.tsx#L225)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 ContentArticlesListPage > shows released state and hides every mutation action for a read-only operator (4.12s)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A15 · `/content/articles/form`

直链或页内入口，路由门槛为`content.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L258) · [ArticleEditorPage](../../apps/admin/src/pages/content/article-editor-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“逐文件检查短模块的配置、导出与运行行为”。入口本身原先只有短模块通用说明。共享测试记了版本冲突，但没有把该种编辑页和本页输入合同对应起来。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L143) · [首轮关联记录 L152](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L152)
- **本轮源码。** 入口把 article 传给共享编辑器。将 Markdown 解析为区块，格式错误定位到行，连同封面 ID 构建文章请求。读取按代数丢弃旧结果，创建/修改按请求内容复用键，更新带 expectedVersion。发布/归档单独要求 content.publish、确认原因和版本，冲突锁定直到重读。 [routes.config.ts L259](../../apps/admin/src/routes/routes.config.ts#L259) · [article-editor-page.tsx L6](../../apps/admin/src/pages/content/article-editor-page.tsx#L6) · [content-editor-page.tsx L123](../../apps/admin/src/pages/content/content-editor-page.tsx#L123) · [content-editor-page.tsx L151](../../apps/admin/src/pages/content/content-editor-page.tsx#L151) · [content-editor-page.tsx L199](../../apps/admin/src/pages/content/content-editor-page.tsx#L199) · [content-editor-page.tsx L234](../../apps/admin/src/pages/content/content-editor-page.tsx#L234) · [content-editor-page.tsx L315](../../apps/admin/src/pages/content/content-editor-page.tsx#L315) · [content-editor-page.tsx L366](../../apps/admin/src/pages/content/content-editor-page.tsx#L366) · [content-editor-page.tsx L242](../../apps/admin/src/pages/content/content-editor-page.tsx#L242) · [content-editor.test.tsx L161](../../apps/admin/src/pages/content/content-editor.test.tsx#L161)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 Content editor > requires a successful reload after a article conflict even after reset or a failed reload (7.10s)。未执行该页完整浏览器流程。 该用例在上轮全量单测达到 10 秒超时（该文件共 4 项超时）。
- **发现或待核实项。** 无

### A16 · `/storefront/themes`

侧栏入口，路由门槛为`themes.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L273) · [ThemesPage](../../apps/admin/src/pages/storefront/themes-page.tsx)。

- **原有证据不足。** 原清单沿用了编辑器预览、重试、树节点等描述，原测试证据停在报错及空态下的路由标题，未追踪新建设计的失败重试。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L262)
- **本轮源码。** 核对主题和草稿并行读取、独立的已上线回执状态、过期请求和写权限。检查创建成功后的打开行为、临时失败后继续使用同一对话框，以及客户端生成操作键和服务端插入草稿的相互作用。 [routes.config.ts L283](../../apps/admin/src/routes/routes.config.ts#L283) · [themes-page.tsx L94](../../apps/admin/src/pages/storefront/themes-page.tsx#L94) · [themes-page.tsx L143](../../apps/admin/src/pages/storefront/themes-page.tsx#L143) · [themes-page.tsx L159](../../apps/admin/src/pages/storefront/themes-page.tsx#L159) · [themes-page.tsx L365](../../apps/admin/src/pages/storefront/themes-page.tsx#L365) · [themes-page.test.tsx L202](../../apps/admin/src/pages/storefront/themes-page.test.tsx#L202) · [api.ts L173](../../apps/admin/src/services/storefront/api.ts#L173) · [api.ts L433](../../apps/admin/src/services/storefront/api.ts#L433) · [app.ts L1956](../../apps/api/src/http/app.ts#L1956) · [service.ts L930](../../apps/api/src/storefront-experience/service.ts#L930) · [service.ts L941](../../apps/api/src/storefront-experience/service.ts#L941)
- **运行证据。** 本轮使用真实创建服务及完成迁移的内存 SQLite，用同一商户、名称、fashion-store 1.5.0 与 source-parity 预设创建两次，得到两个不同 ID、数据库两行。未模拟 HTTP 丢包或启动浏览器。
- **发现或待核实项。** 新增 P2，新建设计若已成功写库但客户端未收到响应，商家在原对话框重试会使用新幂等键。后端允许相同名称与预设创建两份独立草稿。关联 R54。

### A17 · `/storefront/editor/:draftId`

直链或页内入口，路由门槛为`themes.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L289) · [ThemeEditorPage](../../apps/admin/src/pages/storefront/theme-editor-page.tsx)。

- **原有证据充分。** 原报告装修发布链已定位版本、批准人、Snapshot、构建标记与运行读取，关联测试有预览重试保留编辑、未决发布阻止第二次写入。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L256) · [首轮关联记录 L236](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L236) · [R15](../../docs/progress/2026-12-10-full-repository-code-review.md#L85) · [R40](../../docs/progress/2026-12-10-full-repository-code-review.md#L110)
- **本轮源码。** 检查草稿 ID、身份和权限切换后的编辑会话范围，以及未保存时的离开拦截。保存使用现有版本并忽略已经离开的会话，冲突走恢复。打开审阅和提交前复核批准/当前线上版本。对照轮询取消、失败恢复、留住待保存编辑及发布的 API 边界。 路由导出与实际编辑器已对账。旧主题链接保留查询和片段。 [routes.config.ts L298](../../apps/admin/src/routes/routes.config.ts#L298) · [visual-editor-page.tsx L60](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L60) · [visual-editor-page.tsx L110](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L110) · [visual-editor-page.tsx L165](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L165) · [visual-editor-page.tsx L246](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L246) · [visual-editor-page.tsx L268](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L268) · [visual-editor-page.tsx L275](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L275) · [visual-editor-page.tsx L682](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.tsx#L682) · [review-panel.tsx L303](../../apps/admin/src/pages/storefront/theme-editor/review-panel.tsx#L303) · [review-panel.tsx L349](../../apps/admin/src/pages/storefront/theme-editor/review-panel.tsx#L349) · [use-publication-status.ts L58](../../apps/admin/src/pages/storefront/theme-editor/use-publication-status.ts#L58) · [storefront-publications.ts L482](../../apps/api/src/publishing/storefront-publications.ts#L482) · [visual-editor-page.test.tsx L548](../../apps/admin/src/pages/storefront/theme-editor/visual-editor-page.test.tsx#L548) · [publication.test.tsx L129](../../apps/admin/src/pages/storefront/theme-editor/publication.test.tsx#L129) · [theme-editor-page.tsx L2](../../apps/admin/src/pages/storefront/theme-editor-page.tsx#L2) · [router.tsx L79](../../apps/admin/src/routes/router.tsx#L79) · [router.tsx L85](../../apps/admin/src/routes/router.tsx#L85) · [router.tsx L145](../../apps/admin/src/routes/router.tsx#L145)
- **运行证据。** 上轮后台 jsdom 未列实际编辑器/发布测试模块为失败，另有服务端既有发布测试 15 项通过。本轮静态核对源码与断言，未执行真实发布或浏览器编辑。
- **发现或待核实项。** 已有 R15 涉及公告编辑与公开渲染不一致，R40 涉及改色后的静态预览构建失败。

### A18 · `/storefront/navigation`

侧栏入口，路由门槛为`navigation.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L304) · [NavigationPage](../../apps/admin/src/pages/storefront/navigation-page.tsx)。

- **原有证据充分。** 原记录对应版本、重试、树与目标。jsdom 断言只读用户不拉资源，浏览器测试源代码还断言失败保留原因，并仅用已保存版本发布。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L227)
- **本轮源码。** 核对页头与页脚菜单、权限、加载/重载，树修改后按 expectedVersion 保存。同一提交在暂时失败后沿用操作键。检查尚有未保存修改时的发布阻断，以及发布/回退对当前版本与理由的依赖，并同服务端比较。 [routes.config.ts L314](../../apps/admin/src/routes/routes.config.ts#L314) · [navigation-page.tsx L141](../../apps/admin/src/pages/storefront/navigation-page.tsx#L141) · [navigation-page.tsx L172](../../apps/admin/src/pages/storefront/navigation-page.tsx#L172) · [navigation-page.tsx L241](../../apps/admin/src/pages/storefront/navigation-page.tsx#L241) · [navigation-page.tsx L274](../../apps/admin/src/pages/storefront/navigation-page.tsx#L274) · [navigation-page.tsx L314](../../apps/admin/src/pages/storefront/navigation-page.tsx#L314) · [navigation-page.tsx L496](../../apps/admin/src/pages/storefront/navigation-page.tsx#L496) · [navigation-page.tsx L700](../../apps/admin/src/pages/storefront/navigation-page.tsx#L700) · [navigation-page.tsx L719](../../apps/admin/src/pages/storefront/navigation-page.tsx#L719) · [navigation-api.ts L46](../../apps/admin/src/services/storefront/navigation-api.ts#L46) · [navigation.ts L375](../../apps/api/src/storefront/navigation.ts#L375) · [navigation.ts L433](../../apps/api/src/storefront/navigation.ts#L433) · [navigation-page.test.tsx L478](../../apps/admin/src/pages/storefront/navigation-page.test.tsx#L478) · [navigation-page.browser.test.tsx L166](../../apps/admin/src/pages/storefront/navigation-page.browser.test.tsx#L166)
- **运行证据。** 上轮后台 jsdom 全套执行，该页的单测文件不在失败清单。本轮核对源码与断言，未重跑该页或启动浏览器。
- **发现或待核实项。** 无新增

### A19 · `/reports/orders`

侧栏入口，路由门槛为`reporting.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L320) · [OrderReportPage](../../apps/admin/src/pages/reports/order-report-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“报表筛选、下载和显示单位”。原页条目及同页测试记录了金额、筛选与只读用户导出边界。R06 提供下载实际响应，R19 提供后端查询条件。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L197) · [首轮关联记录 L196](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L196) · [R06](../../docs/progress/2026-12-10-full-repository-code-review.md#L25) · [R19](../../docs/progress/2026-12-10-full-repository-code-review.md#L89)
- **本轮源码。** reporting.read 决定入口。校验入站日期与时区，再按已提交条件绑定金额列。reporting.export 可提交含原因与确认的当前筛选快照，同内容重试复用键。pending 手查状态，ready 才显示下载链接。 [routes.config.ts L321](../../apps/admin/src/routes/routes.config.ts#L321) · [order-report-page.tsx L59](../../apps/admin/src/pages/reports/order-report-page.tsx#L59) · [order-report-page.tsx L82](../../apps/admin/src/pages/reports/order-report-page.tsx#L82) · [order-report-page.tsx L163](../../apps/admin/src/pages/reports/order-report-page.tsx#L163) · [order-report-page.tsx L175](../../apps/admin/src/pages/reports/order-report-page.tsx#L175) · [order-report-page.tsx L263](../../apps/admin/src/pages/reports/order-report-page.tsx#L263) · [order-report-page.tsx L285](../../apps/admin/src/pages/reports/order-report-page.tsx#L285) · [order-report-page.tsx L299](../../apps/admin/src/pages/reports/order-report-page.tsx#L299) · [api.ts L48](../../apps/admin/src/services/reporting/api.ts#L48) · [order-report-page.test.tsx L359](../../apps/admin/src/pages/reports/order-report-page.test.tsx#L359)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 OrderReportPage > normalizes invalid inbound report parameters before showing or requesting them (907ms)。未执行该页完整浏览器流程。 上轮全量单测该用例通过，该文件另有 5 项超时。
- **发现或待核实项。** 已有 R06、R19

### A20 · `/settings/identity`

侧栏入口，路由门槛为`identity.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L336) · [StoreIdentityPage](../../apps/admin/src/pages/settings/store-identity-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原同页测试记录了首读失败只允许重读，R22 又将页面使用的媒体接口和上传类型对到具体源码。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L220) · [首轮关联记录 L219](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L219) · [R22](../../docs/progress/2026-12-10-full-repository-code-review.md#L92)
- **本轮源码。** identity.read 允许读，identity.write 才能修改。首读未就绪和媒体上传中均阻止保存，提交四种标志图、店名与 SEO，附当前版本。冲突显示可修复引用并允许重新读取。 [routes.config.ts L337](../../apps/admin/src/routes/routes.config.ts#L337) · [store-identity-page.tsx L51](../../apps/admin/src/pages/settings/store-identity-page.tsx#L51) · [store-identity-page.tsx L99](../../apps/admin/src/pages/settings/store-identity-page.tsx#L99) · [store-identity-page.tsx L126](../../apps/admin/src/pages/settings/store-identity-page.tsx#L126) · [store-identity-page.tsx L135](../../apps/admin/src/pages/settings/store-identity-page.tsx#L135) · [store-identity-page.tsx L160](../../apps/admin/src/pages/settings/store-identity-page.tsx#L160) · [store-identity-page.tsx L179](../../apps/admin/src/pages/settings/store-identity-page.tsx#L179) · [store-identity-media.ts L25](../../apps/admin/src/services/platform/store-identity-media.ts#L25) · [store-identity-page.test.tsx L85](../../apps/admin/src/pages/settings/store-identity-page.test.tsx#L85)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 StoreIdentityPage > offers a read retry without exposing a writable blank form after a load failure (431ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 已有 R22

### A21 · `/settings/contact`

侧栏入口，路由门槛为`settings.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L352) · [ContactSettingsPage](../../apps/admin/src/pages/settings/contact-settings-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原同页测试抽核的是各状态标题，未对上双版本写入、位置草稿与冲突比较。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L202) · [首轮关联记录 L201](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L201)
- **本轮源码。** settings.read/write 分层。地点抽屉未确认时阻止全页提交。规范化地点和社交字段，一起提交 launch/profile 两个旧版本。冲突可读服务器最新版比较，显式接受后才覆盖当前草稿。 [routes.config.ts L353](../../apps/admin/src/routes/routes.config.ts#L353) · [contact-settings-page.tsx L109](../../apps/admin/src/pages/settings/contact-settings-page.tsx#L109) · [contact-settings-page.tsx L159](../../apps/admin/src/pages/settings/contact-settings-page.tsx#L159) · [contact-settings-page.tsx L170](../../apps/admin/src/pages/settings/contact-settings-page.tsx#L170) · [contact-settings-page.tsx L193](../../apps/admin/src/pages/settings/contact-settings-page.tsx#L193) · [contact-settings-page.tsx L214](../../apps/admin/src/pages/settings/contact-settings-page.tsx#L214) · [contact-location-drawer.tsx L38](../../apps/admin/src/pages/settings/contact-location-drawer.tsx#L38) · [contact-profile.ts L113](../../apps/api/src/settings/contact-profile.ts#L113) · [contact-settings-page.test.tsx L125](../../apps/admin/src/pages/settings/contact-settings-page.test.tsx#L125)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 ContactSettingsPage > discards an unfinished location without changing or saving the page draft (705ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A22 · `/settings/launch`

侧栏入口，路由门槛为`settings.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L368) · [LaunchSettingsPage](../../apps/admin/src/pages/settings/launch-settings-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原同页测试核过健康读取失败仍可提交完整配置和原因。未对账并发编辑和服务端替换行为。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L206) · [首轮关联记录 L205](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L205)
- **本轮源码。** settings.read 后分别读取配置、健康和配送区，settings.write 才能保存。带原因全量提交旧配置与当前表单。后端保留联系邮箱但未比较版本，旧页面能回写他人刚更新的经营字段。 [routes.config.ts L369](../../apps/admin/src/routes/routes.config.ts#L369) · [launch-settings-page.tsx L58](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L58) · [launch-settings-page.tsx L86](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L86) · [launch-settings-page.tsx L129](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L129) · [launch-settings-page.tsx L169](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L169) · [launch-settings-page.tsx L221](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L221) · [launch-settings-page.tsx L225](../../apps/admin/src/pages/settings/launch-settings-page.tsx#L225) · [api.ts L160](../../apps/admin/src/services/platform/api.ts#L160) · [launch-configuration.ts L280](../../apps/api/src/settings/launch-configuration.ts#L280) · [launch-settings-page.test.tsx L135](../../apps/admin/src/pages/settings/launch-settings-page.test.tsx#L135)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 LaunchSettingsPage > saves the complete configuration and reason even when health fails (592ms)。未执行该页完整浏览器流程。 另以真实更新函数和内存 SQLite 复核两份旧快照写入，第二次只改预留时长，订单前缀 NEW 被恢复为 ORD。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 新增，并发编辑经营设置时，较晚保存会覆盖先前已保存的其他字段。关联 R53。

### A23 · `/settings/shipping`

侧栏入口，路由门槛为`settings.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L384) · [ShippingSettingsPage](../../apps/admin/src/pages/settings/shipping-settings-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“确认请求、写入和分页边界”。原 R26/R36 与同页测试已证新增重试和国家数上限，未验证编辑已有区时两个快照互相覆盖。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L217) · [首轮关联记录 L216](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L216) · [R26](../../docs/progress/2026-12-10-full-repository-code-review.md#L96) · [R36](../../docs/progress/2026-12-10-full-repository-code-review.md#L106)
- **本轮源码。** settings.read 才显示清单，写入需 settings.write。载入既有区时复制方法及国家给抽屉，校验名称、国家与原因并整组提交。API 更新时先停用全部方法，再按旧清单覆盖费率。没有版本条件。 [routes.config.ts L385](../../apps/admin/src/routes/routes.config.ts#L385) · [shipping-settings-page.tsx L63](../../apps/admin/src/pages/settings/shipping-settings-page.tsx#L63) · [shipping-settings-page.tsx L85](../../apps/admin/src/pages/settings/shipping-settings-page.tsx#L85) · [shipping-settings-page.tsx L93](../../apps/admin/src/pages/settings/shipping-settings-page.tsx#L93) · [shipping-settings-page.tsx L272](../../apps/admin/src/pages/settings/shipping-settings-page.tsx#L272) · [shipping-settings-page.tsx L286](../../apps/admin/src/pages/settings/shipping-settings-page.tsx#L286) · [api.ts L18](../../apps/admin/src/services/shipping/api.ts#L18) · [settings.ts L159](../../apps/api/src/shipping/settings.ts#L159) · [settings.ts L171](../../apps/api/src/shipping/settings.ts#L171) · [shipping-settings-page.test.tsx L152](../../apps/admin/src/pages/settings/shipping-settings-page.test.tsx#L152)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 ShippingSettingsPage > does not read the shipping directory or offer writes without settings.read (179ms)。未执行该页完整浏览器流程。 另以真实更新函数和内存 SQLite 复核两份旧快照写入，第二次只改区名，费率由 623 被恢复为 500。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 已有 R26、R36。新增，旧配送区表单可覆盖另一操作员刚保存的运费或方法状态。关联 R52。

### A24 · `/settings/policies`

侧栏入口，路由门槛为`policies.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L400) · [PoliciesPage](../../apps/admin/src/pages/settings/policies-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原同页测试明确记录游标读取失败与带版本的评审导航，涵盖该清单页的核心读链。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L209) · [首轮关联记录 L208](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L208)
- **本轮源码。** policies.read 读清单，policies.write 开新建。继续加载按 nextCursor 追加，刷新重建已看过的页数。review/version 参数选择抽屉版本，审核或发布分别检查权限、原因和旧版本，冲突要求重新审阅。 [routes.config.ts L401](../../apps/admin/src/routes/routes.config.ts#L401) · [policies-page.tsx L35](../../apps/admin/src/pages/settings/policies-page.tsx#L35) · [policies-page.tsx L43](../../apps/admin/src/pages/settings/policies-page.tsx#L43) · [policies-page.tsx L54](../../apps/admin/src/pages/settings/policies-page.tsx#L54) · [policies-page.tsx L94](../../apps/admin/src/pages/settings/policies-page.tsx#L94) · [policies-page.tsx L183](../../apps/admin/src/pages/settings/policies-page.tsx#L183) · [policy-review-drawer.tsx L88](../../apps/admin/src/pages/settings/policy-review-drawer.tsx#L88) · [policy-review-drawer.tsx L110](../../apps/admin/src/pages/settings/policy-review-drawer.tsx#L110) · [policies-page.test.tsx L67](../../apps/admin/src/pages/settings/policies-page.test.tsx#L67)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 PoliciesPage > retains the cursor on an incremental read failure and opens the selected version with guide provenance (1.85s)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A25 · `/settings/policies/form`

直链或页内入口，路由门槛为`policies.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L416) · [PolicyFormPage](../../apps/admin/src/pages/settings/policy-form-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原表记录的是设置恢复、冲突与分页，没有对应到本页区分更新/创建、只读改路由以及版本校验的证据。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L210) · [首轮关联记录 L208](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L208)
- **本轮源码。** 模式解析区分读写，readonly 跳回含 review 标识的列表。修改先加载权威版本，保存时校验 id 并带 expectedVersion。建新不附旧版本。slug 冲突提示在字段上，版本冲突阻止重复写入，可重读。每次路由/权限变化重建内部表单。 [routes.config.ts L417](../../apps/admin/src/routes/routes.config.ts#L417) · [policy-form-page.tsx L47](../../apps/admin/src/pages/settings/policy-form-page.tsx#L47) · [policy-form-page.tsx L70](../../apps/admin/src/pages/settings/policy-form-page.tsx#L70) · [policy-form-page.tsx L98](../../apps/admin/src/pages/settings/policy-form-page.tsx#L98) · [policy-form-page.tsx L121](../../apps/admin/src/pages/settings/policy-form-page.tsx#L121) · [policy-form-page.tsx L137](../../apps/admin/src/pages/settings/policy-form-page.tsx#L137) · [policy-form-page.tsx L274](../../apps/admin/src/pages/settings/policy-form-page.tsx#L274) · [policy-form-page.tsx L282](../../apps/admin/src/pages/settings/policy-form-page.tsx#L282) · [api.ts L114](../../apps/admin/src/services/platform/api.ts#L114) · [policies-page.test.tsx L312](../../apps/admin/src/pages/settings/policies-page.test.tsx#L312)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 PoliciesPage > resets edits and validation to the last loaded policy without writing (1.76s)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A26 · `/access/users`

侧栏入口，路由门槛为`iam.users.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L431) · [UsersPage](../../apps/admin/src/pages/iam/users-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“确认请求、写入和分页边界”。原 R21 具体定位角色首 100 条，原覆盖与 IAM 测试还记有邀请及列表分页。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L177) · [首轮关联记录 L170](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L170) · [R21](../../docs/progress/2026-12-10-full-repository-code-review.md#L91)
- **本轮源码。** 员工、邀请各自保留页码与状态筛选。查询、重发和撤销分权，重大操作校验版本。邀请额外要求能读角色，过滤可委派项。建立邀请时同 payload 重试复用操作键。第一页角色上限仍在。 [routes.config.ts L432](../../apps/admin/src/routes/routes.config.ts#L432) · [users-page.tsx L77](../../apps/admin/src/pages/iam/users-page.tsx#L77) · [users-page.tsx L272](../../apps/admin/src/pages/iam/users-page.tsx#L272) · [users-page.tsx L292](../../apps/admin/src/pages/iam/users-page.tsx#L292) · [users-page.tsx L330](../../apps/admin/src/pages/iam/users-page.tsx#L330) · [users-page.tsx L394](../../apps/admin/src/pages/iam/users-page.tsx#L394) · [users-page.tsx L574](../../apps/admin/src/pages/iam/users-page.tsx#L574) · [users-page.tsx L597](../../apps/admin/src/pages/iam/users-page.tsx#L597) · [users-page.tsx L779](../../apps/admin/src/pages/iam/users-page.tsx#L779) · [api.ts L51](../../apps/admin/src/services/iam/api.ts#L51) · [iam-pages.test.tsx L629](../../apps/admin/src/pages/iam/iam-pages.test.tsx#L629)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 IAM management pages > keeps invite failures actionable and supports an idempotent retry (896ms)。未执行该页完整浏览器流程。 上轮全量单测该用例通过，该文件另有 11 项超时。
- **发现或待核实项。** 已有 R21

### A27 · `/access/users/:id`

直链或页内入口，路由门槛为`iam.users.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L443) · [UserDetailPage](../../apps/admin/src/pages/iam/user-detail-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“确认请求、写入和分页边界”。原 R21 对应编辑器的角色读取位置。原 IAM 验证同时记录身份更新、分页和版本边界。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L176) · [首轮关联记录 L170](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L170) · [R21](../../docs/progress/2026-12-10-full-repository-code-review.md#L91)
- **本轮源码。** 匹配 URL 的员工 ID 才可采用缓存记录，读失败可重试。写入同时检查非本人和写权限，改角色/状态先确认，再携旧版本 PATCH。过时则重读权威记录。角色候选仅首 100 条。 [routes.config.ts L444](../../apps/admin/src/routes/routes.config.ts#L444) · [user-detail-page.tsx L43](../../apps/admin/src/pages/iam/user-detail-page.tsx#L43) · [user-detail-page.tsx L81](../../apps/admin/src/pages/iam/user-detail-page.tsx#L81) · [user-detail-page.tsx L101](../../apps/admin/src/pages/iam/user-detail-page.tsx#L101) · [user-detail-page.tsx L142](../../apps/admin/src/pages/iam/user-detail-page.tsx#L142) · [user-detail-page.tsx L152](../../apps/admin/src/pages/iam/user-detail-page.tsx#L152) · [user-detail-page.tsx L167](../../apps/admin/src/pages/iam/user-detail-page.tsx#L167) · [user-detail-page.tsx L235](../../apps/admin/src/pages/iam/user-detail-page.tsx#L235) · [api.ts L39](../../apps/admin/src/services/iam/api.ts#L39) · [iam-pages.test.tsx L772](../../apps/admin/src/pages/iam/iam-pages.test.tsx#L772)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 IAM management pages > prevents self-modification (59ms)。未执行该页完整浏览器流程。 上轮全量单测该用例通过，该文件另有 11 项超时。
- **发现或待核实项。** 已有 R21

### A28 · `/access/roles`

侧栏入口，路由门槛为`iam.roles.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L456) · [RolesPage](../../apps/admin/src/pages/iam/roles-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“权限范围、角色降权确认与审计分页”。原清单混合了角色降权及审计分页，未对上本页新建角色及网络响应不明后的恢复过程。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L175) · [首轮关联记录 L170](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L170)
- **本轮源码。** iam.roles.read 允许搜索、真分页和查看。写操作及可委派权限来自会话。抽屉用固定角色 key 创建。遇 key 已存在时回读同键并确认完整 payload 一致才报告成功，成功后重读列表。 [routes.config.ts L457](../../apps/admin/src/routes/routes.config.ts#L457) · [roles-page.tsx L99](../../apps/admin/src/pages/iam/roles-page.tsx#L99) · [roles-page.tsx L106](../../apps/admin/src/pages/iam/roles-page.tsx#L106) · [roles-page.tsx L130](../../apps/admin/src/pages/iam/roles-page.tsx#L130) · [roles-page.tsx L162](../../apps/admin/src/pages/iam/roles-page.tsx#L162) · [roles-page.tsx L188](../../apps/admin/src/pages/iam/roles-page.tsx#L188) · [roles-page.tsx L195](../../apps/admin/src/pages/iam/roles-page.tsx#L195) · [api.ts L78](../../apps/admin/src/services/iam/api.ts#L78) · [iam-pages.test.tsx L845](../../apps/admin/src/pages/iam/iam-pages.test.tsx#L845)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 IAM management pages > commits role search explicitly, resets it, and paginates with the accepted page size (738ms)。未执行该页完整浏览器流程。 上轮全量单测该用例通过，该文件另有 11 项超时。
- **发现或待核实项。** 无

### A29 · `/access/roles/:id`

直链或页内入口，路由门槛为`iam.roles.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L468) · [RoleDetailPage](../../apps/admin/src/pages/iam/role-detail-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“权限范围、角色降权确认与审计分页”。原清单提到权限范围及降权确认。原 IAM 测试条目无对应断言，且保护角色/降权相关用例在上次全量中超时。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L174) · [首轮关联记录 L170](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L170)
- **本轮源码。** 读 IAM 角色时按请求代数丢弃迟到响应。保护角色、本人角色及超出委派范围时只读。减少权限先确认，再提交完整已选叶权限和版本。过时版本重读，归档另检查系统角色与依赖。 [routes.config.ts L469](../../apps/admin/src/routes/routes.config.ts#L469) · [role-detail-page.tsx L63](../../apps/admin/src/pages/iam/role-detail-page.tsx#L63) · [role-detail-page.tsx L73](../../apps/admin/src/pages/iam/role-detail-page.tsx#L73) · [role-detail-page.tsx L102](../../apps/admin/src/pages/iam/role-detail-page.tsx#L102) · [role-detail-page.tsx L118](../../apps/admin/src/pages/iam/role-detail-page.tsx#L118) · [role-detail-page.tsx L149](../../apps/admin/src/pages/iam/role-detail-page.tsx#L149) · [role-detail-page.tsx L215](../../apps/admin/src/pages/iam/role-detail-page.tsx#L215) · [role-detail-page.tsx L353](../../apps/admin/src/pages/iam/role-detail-page.tsx#L353) · [api.ts L87](../../apps/admin/src/services/iam/api.ts#L87) · [iam-pages.test.tsx L1424](../../apps/admin/src/pages/iam/iam-pages.test.tsx#L1424)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 IAM management pages > keeps protected roles read only while allowing permission browsing (990ms)。未执行该页完整浏览器流程。 该用例在上轮全量单测达到 10 秒超时（该文件共 11 项超时）。
- **发现或待核实项。** 无

### A30 · `/privacy`

侧栏入口，路由门槛为`privacy.manage`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L481) · [PrivacyPage](../../apps/admin/src/pages/privacy/privacy-page.tsx)。

- **原有证据不足。** 原覆盖清单记为“确认请求、写入和分页边界”。原同页测试抽核过期导出可见但不可下载，未对应新建和更正/删除表单的写入意图恢复。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L194) · [首轮关联记录 L193](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L193)
- **本轮源码。** privacy.manage 控制路由，列表可见请求结果。仅 export_created、未到期才显示下载，下载错误留在当前页面。请求按操作类型组装邮箱、更正字段、理由，内容相同复用操作键，成功关闭并刷新。 [routes.config.ts L482](../../apps/admin/src/routes/routes.config.ts#L482) · [privacy-page.tsx L86](../../apps/admin/src/pages/privacy/privacy-page.tsx#L86) · [privacy-page.tsx L206](../../apps/admin/src/pages/privacy/privacy-page.tsx#L206) · [privacy-page.tsx L312](../../apps/admin/src/pages/privacy/privacy-page.tsx#L312) · [privacy-page.tsx L323](../../apps/admin/src/pages/privacy/privacy-page.tsx#L323) · [privacy-page.tsx L332](../../apps/admin/src/pages/privacy/privacy-page.tsx#L332) · [routes.config.ts L485](../../apps/admin/src/routes/routes.config.ts#L485) · [api.ts L188](../../apps/admin/src/services/platform/api.ts#L188) · [privacy-page.test.tsx L95](../../apps/admin/src/pages/privacy/privacy-page.test.tsx#L95)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 PrivacyPage > retries a failed list read without executing a privacy request (541ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A31 · `/audit`

侧栏入口，路由门槛为`audit.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L497) · [AuditPage](../../apps/admin/src/pages/audit/audit-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“权限范围、角色降权确认与审计分页”。原清单列有审计分页，同页替换查询失败的重试测试定位到请求参数断言。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L115) · [首轮关联记录 L114](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L114)
- **本轮源码。** audit.read 才挂载。草稿筛选不立即请求，提交或重置清空游标历史，下一页使用服务端游标。换条件读失败清除错配行，重试保持最后提交条件。失败事件用已知诊断码本地翻译。 [routes.config.ts L498](../../apps/admin/src/routes/routes.config.ts#L498) · [audit-page.tsx L55](../../apps/admin/src/pages/audit/audit-page.tsx#L55) · [audit-page.tsx L85](../../apps/admin/src/pages/audit/audit-page.tsx#L85) · [audit-page.tsx L101](../../apps/admin/src/pages/audit/audit-page.tsx#L101) · [audit-page.tsx L109](../../apps/admin/src/pages/audit/audit-page.tsx#L109) · [audit-page.tsx L117](../../apps/admin/src/pages/audit/audit-page.tsx#L117) · [routes.config.ts L501](../../apps/admin/src/routes/routes.config.ts#L501) · [api.ts L171](../../apps/admin/src/services/platform/api.ts#L171) · [audit-page.test.tsx L176](../../apps/admin/src/pages/audit/audit-page.test.tsx#L176)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 AuditPage > ignores an older cursor response after Reset restarts the committed query (3.77s)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A32 · `/operations/jobs`

侧栏入口，路由门槛为`operations.jobs.read`。[路由声明](../../apps/admin/src/routes/routes.config.ts#L513) · [NotificationJobsPage](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“状态恢复、配置冲突与分页”。原同页测试已将重放失败与弹窗保留、无列表重读的具体断言对应。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L184) · [首轮关联记录 L183](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L183)
- **本轮源码。** operations.jobs.read 可筛选分页查看任务，只有 operations.replay 且 dead_letter 可见重放。提交检查权限并携确认原因。相同原因复用 key，失败保持对话框。成功关闭并刷新，过时回调被忽略。 [routes.config.ts L514](../../apps/admin/src/routes/routes.config.ts#L514) · [notification-jobs-page.tsx L121](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L121) · [notification-jobs-page.tsx L219](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L219) · [notification-jobs-page.tsx L241](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L241) · [notification-jobs-page.tsx L249](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L249) · [notification-jobs-page.tsx L370](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L370) · [notification-jobs-page.tsx L379](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L379) · [notification-jobs-page.tsx L389](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.tsx#L389) · [notifications-api.ts L26](../../apps/admin/src/services/operations/notifications-api.ts#L26) · [notification-jobs-page.test.tsx L306](../../apps/admin/src/pages/operations/jobs/notification-jobs-page.test.tsx#L306)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 NotificationJobsPage > keeps the replay modal open and does not reload when replay fails (2.53s)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A33 · `/login`

公开认证页。[login-page.tsx](../../apps/admin/src/pages/auth/login-page.tsx) · [路由声明](../../apps/admin/src/routes/router.tsx#L106)。

- **原有证据充分。** 原覆盖清单记为“会话、登录和恢复真实调用链”。原 R23 具体记录登录后返回路径丢失，scaffold-smoke 还记录拒绝凭据后表单仍可用。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L121) · [首轮关联记录 L120](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L120) · [R06](../../docs/progress/2026-12-10-full-repository-code-review.md#L25) · [R23](../../docs/progress/2026-12-10-full-repository-code-review.md#L93)
- **本轮源码。** RedirectIfAuthenticated 先判断会话。表单校验邮箱、密码与提交锁，通过 auth context 提交并展示认证错误。RequireAuth 已保存源路径，但登录后仍定向根入口。 [router.tsx L106](../../apps/admin/src/routes/router.tsx#L106) · [login-page.tsx L15](../../apps/admin/src/pages/auth/login-page.tsx#L15) · [login-page.tsx L20](../../apps/admin/src/pages/auth/login-page.tsx#L20) · [login-page.tsx L25](../../apps/admin/src/pages/auth/login-page.tsx#L25) · [login-page.tsx L36](../../apps/admin/src/pages/auth/login-page.tsx#L36) · [login-page.tsx L52](../../apps/admin/src/pages/auth/login-page.tsx#L52) · [api.ts L18](../../apps/admin/src/services/auth/api.ts#L18) · [auth-route-guards.tsx L55](../../apps/admin/src/routes/auth-route-guards.tsx#L55) · [login-page.test.tsx L90](../../apps/admin/src/pages/auth/login-page.test.tsx#L90)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 administrator password login > renders the API error after invalid credentials (350ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 已有 R23。R06 影响会话恢复

### A34 · `/forgot-password`

公开认证页。[forgot-password-page.tsx](../../apps/admin/src/pages/auth/forgot-password-page.tsx) · [路由声明](../../apps/admin/src/routes/router.tsx#L114)。

- **原有证据不足。** 原覆盖清单记为“会话、登录和恢复真实调用链”。原条目通称会话恢复。原共享测试记录所列断言针对激活，没有将忘记密码的普通账号/保护账号分别对应。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L119) · [首轮关联记录 L122](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L122)
- **本轮源码。** 匿名入口提交已校验邮箱，以提交锁防重复。普通账号显示不暴露存在性的统一提示，已保护管理员的后端错误按既定恢复流程显示指引，失败可重试。 [router.tsx L114](../../apps/admin/src/routes/router.tsx#L114) · [forgot-password-page.tsx L17](../../apps/admin/src/pages/auth/forgot-password-page.tsx#L17) · [forgot-password-page.tsx L23](../../apps/admin/src/pages/auth/forgot-password-page.tsx#L23) · [forgot-password-page.tsx L28](../../apps/admin/src/pages/auth/forgot-password-page.tsx#L28) · [forgot-password-page.tsx L43](../../apps/admin/src/pages/auth/forgot-password-page.tsx#L43) · [api.ts L38](../../apps/admin/src/services/auth/api.ts#L38) · [password-auth.ts L546](../../apps/api/src/iam/password-auth.ts#L546) · [password-reset-pages.test.tsx L122](../../apps/admin/src/pages/auth/password-reset-pages.test.tsx#L122)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 administrator password reset pages > requests password recovery with the complete original email object after a failed attempt (64ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A35 · `/reset-password`

公开认证页。[reset-password-page.tsx](../../apps/admin/src/pages/auth/reset-password-page.tsx) · [路由声明](../../apps/admin/src/routes/router.tsx#L122)。

- **原有证据不足。** 原覆盖清单记为“会话、登录和恢复真实调用链”。原条目泛称会话恢复。原列明的共享测试用例验证激活，不能据此推断重置的缺令牌和确认密码分支。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L123) · [首轮关联记录 L122](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L122)
- **本轮源码。** 匿名入口从 URL 获取 token，缺失时禁用表单。校验密码长度与两次一致后调用确认 API。失败保留可编辑表单。成功显示会话撤销并提供回登录入口。 [router.tsx L122](../../apps/admin/src/routes/router.tsx#L122) · [reset-password-page.tsx L16](../../apps/admin/src/pages/auth/reset-password-page.tsx#L16) · [reset-password-page.tsx L23](../../apps/admin/src/pages/auth/reset-password-page.tsx#L23) · [reset-password-page.tsx L29](../../apps/admin/src/pages/auth/reset-password-page.tsx#L29) · [reset-password-page.tsx L42](../../apps/admin/src/pages/auth/reset-password-page.tsx#L42) · [reset-password-page.tsx L75](../../apps/admin/src/pages/auth/reset-password-page.tsx#L75) · [api.ts L44](../../apps/admin/src/services/auth/api.ts#L44) · [password-reset-pages.test.tsx L151](../../apps/admin/src/pages/auth/password-reset-pages.test.tsx#L151)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 administrator password reset pages > keeps a mismatched reset password at zero writes until corrected (56ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A36 · `/activate`

公开认证页。[activate-account-page.tsx](../../apps/admin/src/pages/auth/activate-account-page.tsx) · [路由声明](../../apps/admin/src/routes/router.tsx#L130)。

- **原有证据充分。** 原覆盖清单记为“会话、登录和恢复真实调用链”。原共享恢复测试明确指出基于 URL 令牌只激活一次，取会话失败不再激活。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L116) · [首轮关联记录 L122](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L122)
- **本轮源码。** 仅匿名访问，令牌缺失仅显示错误。两次密码须匹配。激活成功先标完成，再单独刷新会话，后者失败时保留完成态。 [router.tsx L130](../../apps/admin/src/routes/router.tsx#L130) · [activate-account-page.tsx L16](../../apps/admin/src/pages/auth/activate-account-page.tsx#L16) · [activate-account-page.tsx L25](../../apps/admin/src/pages/auth/activate-account-page.tsx#L25) · [activate-account-page.tsx L31](../../apps/admin/src/pages/auth/activate-account-page.tsx#L31) · [activate-account-page.tsx L33](../../apps/admin/src/pages/auth/activate-account-page.tsx#L33) · [activate-account-page.tsx L46](../../apps/admin/src/pages/auth/activate-account-page.tsx#L46) · [api.ts L23](../../apps/admin/src/services/auth/api.ts#L23) · [password-reset-pages.test.tsx L65](../../apps/admin/src/pages/auth/password-reset-pages.test.tsx#L65)
- **运行证据。** 本轮本地 Rstest/jsdom 定向通过 administrator password reset pages > activates only once with the URL token and does not replay activation after session-read failure (261ms)。未执行该页完整浏览器流程。 上轮全量单测该测试文件通过（全量日志 0 跳过，未列入 5 个失败文件）。
- **发现或待核实项。** 无

### A37 · 受限操作的 403 页面

受保护路由原址显示此界面。[forbidden-page.tsx](../../apps/admin/src/pages/forbidden-page.tsx)。

- **原有证据充分。** 原覆盖清单记为“会话、登录和恢复真实调用链”。R25 已给出无 catalog.read 时的按钮目标及闭环，覆盖该失败页唯一可执行动作。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L161) · [R25](../../docs/progress/2026-12-10-full-repository-code-review.md#L95)
- **本轮源码。** 没有独立可导航 URL，权限守卫原地呈现 403。唯一恢复按钮固定去商品目录，再次受 catalog.read 守卫限制。 [forbidden-page.tsx L13](../../apps/admin/src/pages/forbidden-page.tsx#L13) · [forbidden-page.tsx L18](../../apps/admin/src/pages/forbidden-page.tsx#L18) · [permission-guard.tsx L16](../../apps/admin/src/shared/components/permission-guard.tsx#L16) · [routes.config.ts L123](../../apps/admin/src/routes/routes.config.ts#L123)
- **运行证据。** 本轮静态核对，未单独运行该状态或跳转。 上轮仅有静态路由/组件记录，未获得该完整状态独立运行的结果。
- **发现或待核实项。** 已有 R25

## 商家编辑器画布

### E01 · `/theme-editor/`

后台全屏编辑器内独立加载的 Nuxt 页面。[index.vue](../../apps/storefront/editor/app/pages/index.vue)。

- **原有证据不足。** 首轮 R15 对照了公开注册表和画布所用组件。此前还运行了画布组合测试和编辑器 Worker 入口测试，未将父窗口初始化、更新回执、渲染失败和断线恢复逐项落到这一入口。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1148) · [R15](../../docs/progress/2026-12-10-full-repository-code-review.md#L85) · [R40](../../docs/progress/2026-12-10-full-repository-code-review.md#L110)
- **本轮源码。** Admin 全屏页承载独立 Nuxt 应用。父窗建立草稿会话后按 revision 发送文档、模板与页面，画布核对来源、会话和时效后组合数据，局部资源缺失进入空态。检查模式选中区块，预览模式转达站内跳转，子窗阻止提交。草稿保存仍由父页处理。轮询失败清除画布并提示重连。 [nuxt.config.ts L60](../../apps/storefront/editor/nuxt.config.ts#L60) · [index.ts L27](../../apps/admin/worker/index.ts#L27) · [preview-pane.tsx L124](../../apps/admin/src/pages/storefront/theme-editor/preview-pane.tsx#L124) · [index.vue L77](../../apps/storefront/editor/app/pages/index.vue#L77) · [index.vue L136](../../apps/storefront/editor/app/pages/index.vue#L136) · [index.vue L205](../../apps/storefront/editor/app/pages/index.vue#L205) · [index.vue L242](../../apps/storefront/editor/app/pages/index.vue#L242) · [store-composition.ts L175](../../apps/storefront/editor/app/store-composition.ts#L175) · [editor-sessions.ts L135](../../apps/api/src/storefront-experience/editor-sessions.ts#L135) · [storefront-editor.test.ts L257](../../apps/storefront/tests/storefront-editor.test.ts#L257) · [verify-storefront-editor.ts L81](../../tools/verify-storefront-editor.ts#L81)
- **运行证据。** 本轮用首轮从该 HEAD 构建的真实画布、本地父窗口和商店 fixture 在 Chromium 完成 ready、初始化、revision 1→2，客户端实际显示修改后的标题。0 次交易请求、0 个页面异常。会话保护按源码核对。
- **发现或待核实项。** 已有 R15、R40。

## 顾客逐页清单

### S01 · `/`

本页 3 个实现分支，首轮证据充分 0 个。 分支均已补查。

**基础店面 · `/` · [index.vue](../../apps/storefront/app/pages/index.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L711)
- **本轮源码。** 无体验快照 基础店面。直接读生成的首个系列与精选商品。没有系列时隐藏系列 CTA，空商品列不产生购买操作。商品卡链接进入真实 slug。 [index.vue L7](../../apps/storefront/app/pages/index.vue#L7) · [index.vue L28](../../apps/storefront/app/pages/index.vue#L28) · [index.vue L46](../../apps/storefront/app/pages/index.vue#L46) · [StorefrontExperience.vue L414](../../apps/storefront/app/StorefrontExperience.vue#L414)
- **运行证据。** 本地 HEAD 独立生成 base 工件，1 个对应 HTML，/（GO FAR.PACK LIGHT.）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**默认 V2 · `/` · [HomeHeroV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/HomeHeroV2.vue)**

- **原有证据不足。** 首轮确认编辑器公告在顾客页消失，但未区分本入口的可购买商品、空分组和 Hero。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L811) · [R15](../../docs/progress/2026-12-10-full-repository-code-review.md#L85) · [R45](../../docs/progress/2026-12-10-full-repository-code-review.md#L115)
- **本轮源码。** 有效快照进入默认 V2。首页按快照的可见区块构建。Hero 读取编辑设置与目录去向，商品分组为空不输出货架，商品加购失败直接返回。公告虽启用仍选空组件。 [StorefrontExperience.vue L59](../../apps/storefront/app/StorefrontExperience.vue#L59) · [redesign-registry.ts L16](../../apps/storefront/app/themes/fashion-store/redesign-registry.ts#L16) · [HomeHeroV2.vue L22](../../apps/storefront/app/themes/fashion-store/components/redesign/HomeHeroV2.vue#L22) · [HomeProductsV2.vue L43](../../apps/storefront/app/themes/fashion-store/components/redesign/HomeProductsV2.vue#L43) · [HomeProductsV2.vue L74](../../apps/storefront/app/themes/fashion-store/components/redesign/HomeProductsV2.vue#L74)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/（Featured lounge/Lounge collection）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/（Featured lounge/Lounge collection）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R15、R45（首页同样无加购失败提示）

**旧版主题 · `/?legacy=1`、`/?legacy=true` · [registry.ts](../../apps/storefront/app/themes/fashion-store/successor/registry.ts)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L924)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。按快照可见区块组成 Hero、品牌和商品。读取发布或 fixture 分组，指向资源或记本地意图，不发布配置。NAV 点击推送目标自身的 query，不强制在下一页延续 legacy。 [redesign-registry.ts L30](../../apps/storefront/app/themes/fashion-store/redesign-registry.ts#L30) · [registry.ts L19](../../apps/storefront/app/themes/fashion-store/successor/registry.ts#L19) · [StorefrontExperience.vue L369](../../apps/storefront/app/StorefrontExperience.vue#L369) · [composer.ts L982](../../apps/storefront/app/theme-engine/composer.ts#L982)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** 无新发现。关联 R61。

### S02 · `/shop`

本页 6 个实现分支，首轮证据充分 0 个。 分支均已补查。

**默认 V2 · `/shop` · [StorefrontCollectionPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue)**

- **原有证据不足。** 首轮 R45/R46 已核对通用网格，但没有区分该路径的布局分支、默认集合与 canonical。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L820) · [R45](../../docs/progress/2026-12-10-full-repository-code-review.md#L115) · [R46](../../docs/progress/2026-12-10-full-repository-code-review.md#L116)
- **本轮源码。** 有效快照进入默认 V2。同一 Shop 浏览业务，布局为 left。三个路由独立可直达、canonical 均为 /shop。实时颜色/尺码、价格排序触发库存查询。失败保留筛选芯片却显示完整列表。单 SKU 快速加购异常无状态。 [page-contracts.ts L57](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L57) · [catalog-presentation.ts L126](../../apps/storefront/app/themes/fashion-store/contracts/catalog-presentation.ts#L126) · [StorefrontCollectionPageV2.vue L116](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L116) · [StorefrontCollectionPageV2.vue L158](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L158) · [StorefrontCollectionPageV2.vue L204](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L204)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/shop（Shop）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/shop（Shop）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R45、R46

**旧版主题 · `/shop?legacy=1` · [FashionStoreShopPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L808)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。同一 Shop 浏览的 left 布局。冻结商品与可用变体过滤，异步库存失败展示重试，移动筛选草稿和应用分开。未选择筛选时可继续查看原目录。 [page-contracts.ts L57](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L57) · [FashionStoreShopPage.vue L56](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L56) · [FashionStoreShopPage.vue L145](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L145) · [FashionStoreShopPage.vue L356](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L356)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** 无新发现。关联 R61。

**默认 V2 · `/shop/no-sidebar` · [StorefrontCollectionPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue)**

- **原有证据不足。** 首轮 R45/R46 已核对通用网格，但没有区分该路径的布局分支、默认集合与 canonical。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L820) · [R45](../../docs/progress/2026-12-10-full-repository-code-review.md#L115) · [R46](../../docs/progress/2026-12-10-full-repository-code-review.md#L116)
- **本轮源码。** 有效快照进入默认 V2。同一 Shop 浏览业务，布局为 none。三个路由独立可直达、canonical 均为 /shop。实时颜色/尺码、价格排序触发库存查询。失败保留筛选芯片却显示完整列表。单 SKU 快速加购异常无状态。 [page-contracts.ts L68](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L68) · [catalog-presentation.ts L126](../../apps/storefront/app/themes/fashion-store/contracts/catalog-presentation.ts#L126) · [StorefrontCollectionPageV2.vue L116](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L116) · [StorefrontCollectionPageV2.vue L158](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L158) · [StorefrontCollectionPageV2.vue L204](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L204)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/shop/no-sidebar（Shop）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/shop/no-sidebar（Shop）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R45、R46

**旧版主题 · `/shop/no-sidebar?legacy=1` · [FashionStoreShopPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L808)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。同一 Shop 浏览的 none 布局。冻结商品与可用变体过滤，异步库存失败展示重试，移动筛选草稿和应用分开。未选择筛选时可继续查看原目录。 [page-contracts.ts L68](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L68) · [FashionStoreShopPage.vue L56](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L56) · [FashionStoreShopPage.vue L145](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L145) · [FashionStoreShopPage.vue L356](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L356)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** 无新发现。关联 R61。

**默认 V2 · `/shop/right-sidebar` · [StorefrontCollectionPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue)**

- **原有证据不足。** 首轮 R45/R46 已核对通用网格，但没有区分该路径的布局分支、默认集合与 canonical。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L820) · [R45](../../docs/progress/2026-12-10-full-repository-code-review.md#L115) · [R46](../../docs/progress/2026-12-10-full-repository-code-review.md#L116)
- **本轮源码。** 有效快照进入默认 V2。同一 Shop 浏览业务，布局为 right。三个路由独立可直达、canonical 均为 /shop。实时颜色/尺码、价格排序触发库存查询。失败保留筛选芯片却显示完整列表。单 SKU 快速加购异常无状态。 [page-contracts.ts L79](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L79) · [catalog-presentation.ts L126](../../apps/storefront/app/themes/fashion-store/contracts/catalog-presentation.ts#L126) · [StorefrontCollectionPageV2.vue L116](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L116) · [StorefrontCollectionPageV2.vue L158](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L158) · [StorefrontCollectionPageV2.vue L204](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L204)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/shop/right-sidebar（Shop）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/shop/right-sidebar（Shop）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R45、R46

**旧版主题 · `/shop/right-sidebar?legacy=1` · [FashionStoreShopPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L808)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。同一 Shop 浏览的 right 布局。冻结商品与可用变体过滤，异步库存失败展示重试，移动筛选草稿和应用分开。未选择筛选时可继续查看原目录。 [page-contracts.ts L79](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L79) · [FashionStoreShopPage.vue L56](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L56) · [FashionStoreShopPage.vue L145](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L145) · [FashionStoreShopPage.vue L356](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L356)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** 无新发现。关联 R61。

### S03 · `/collections`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**默认 V2 · `/collections` · [StorefrontCollectionPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L820)
- **本轮源码。** 有效快照进入默认 V2。系列索引分支遍历已发布系列，读取系列封面和目标。不进行 /shop 列表的库存筛选写入。缺图片渲染占位。 [page-contracts.ts L90](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L90) · [catalog-presentation.ts L110](../../apps/storefront/app/themes/fashion-store/contracts/catalog-presentation.ts#L110) · [StorefrontCollectionPageV2.vue L255](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L255)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/collections（Collection）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**旧版主题 · `/collections?legacy=1` · [FashionStoreCollectionPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCollectionPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L799)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。系列索引把呈现分成系列封面页和共享 Shop 网格，只有目录卡片提供导航，空态由规范化模型给出。 [FashionStoreCollectionPage.vue L17](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCollectionPage.vue#L17) · [catalog-presentation.ts L151](../../apps/storefront/app/themes/fashion-store/contracts/catalog-presentation.ts#L151) · [page-contracts.ts L94](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L94)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** 无新发现。关联 R61。

### S04 · `/collections/:slug`

本页 3 个实现分支，首轮证据充分 0 个。 分支均已补查。

**基础店面 · `/collections/:slug` · [\[slug\].vue](../../apps/storefront/app/pages/collections/%5Bslug%5D.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L710)
- **本轮源码。** 无体验快照 基础店面。以 slug 查服务端分片，浏览器使用 SSG payload。缺分片返回 404，有数据渲染同一系列卡片。只读导航。 [\[slug\].vue L7](../../apps/storefront/app/pages/collections/%5Bslug%5D.vue#L7) · [\[slug\].vue L12](../../apps/storefront/app/pages/collections/%5Bslug%5D.vue#L12) · [catalog-loader.server.ts L23](../../apps/storefront/app/utils/catalog-loader.server.ts#L23) · [\[slug\].vue L35](../../apps/storefront/app/pages/collections/%5Bslug%5D.vue#L35)
- **运行证据。** 本地 HEAD 独立生成 base 工件，1 个对应 HTML，/collections/travel-essentials（Travel essentials）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**默认 V2 · `/collections/:slug` · [StorefrontCollectionPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue)**

- **原有证据不足。** 首轮 R45/R46、库存读取测试已给出筛选/加购证据。缺实例 slug 与系列身份匹配。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L820) · [R45](../../docs/progress/2026-12-10-full-repository-code-review.md#L115) · [R46](../../docs/progress/2026-12-10-full-repository-code-review.md#L116)
- **本轮源码。** 有效快照进入默认 V2。仅 live 的发布系列可生成。匹配完整 slug 取得 collectionId，在当前快照的系列页模板里绘制成员商品。不存在的 slug 不改取默认集合。支持排序/颜色筛选及单 SKU 快速加购。 [routes.ts L133](../../apps/storefront/app/theme-engine/routes.ts#L133) · [composer.ts L464](../../apps/storefront/app/theme-engine/composer.ts#L464) · [StorefrontCollectionPageV2.vue L149](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L149) · [StorefrontCollectionPageV2.vue L204](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue#L204)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/collections/travel-essentials（Travel essentials）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R45、R46

**旧版主题 · `/collections/:slug?legacy=1` · [FashionStoreShopPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L808)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。仅 live。同一系列身份和商品集合，经 CollectionPage 分发到旧 Shop 网格。筛选有错误与重试分支。不会生成 fixture 任意 slug。 [routes.ts L133](../../apps/storefront/app/theme-engine/routes.ts#L133) · [FashionStoreCollectionPage.vue L17](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCollectionPage.vue#L17) · [FashionStoreShopPage.vue L56](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L56) · [FashionStoreShopPage.vue L356](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L356)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** 无新发现。关联 R61。

### S05 · `/products/:slug`

本页 3 个实现分支，首轮证据充分 1 个。

**基础店面 · `/products/:slug` · [\[slug\].vue](../../apps/storefront/app/pages/products/%5Bslug%5D.vue)**

- **原有证据不足。** 首轮追到 Nuxt payload 及 R27/R29，未区分该页自身的 API、分片失败和主题实现。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L714) · [R14](../../docs/progress/2026-12-10-full-repository-code-review.md#L84) · [R27](../../docs/progress/2026-12-10-full-repository-code-review.md#L97) · [R29](../../docs/progress/2026-12-10-full-repository-code-review.md#L99) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)
- **本轮源码。** 无体验快照 基础店面。服务端以 slug 查商品 payload，未找到 404。由生成的 ActiveProductPage 渲染。价库存按商品 ID 再取，ID 不符拒绝。加购绑定此 releaseId，删除、更新数量与保存配送由客人购物车处理。分享图片还直接拼接绝对 URL。 [\[slug\].vue L19](../../apps/storefront/app/pages/products/%5Bslug%5D.vue#L19) · [\[slug\].vue L39](../../apps/storefront/app/pages/products/%5Bslug%5D.vue#L39) · [\[slug\].vue L48](../../apps/storefront/app/pages/products/%5Bslug%5D.vue#L48) · [\[slug\].vue L69](../../apps/storefront/app/pages/products/%5Bslug%5D.vue#L69) · [\[slug\].vue L99](../../apps/storefront/app/pages/products/%5Bslug%5D.vue#L99)
- **运行证据。** 本地 HEAD 独立生成 base 工件，1 个对应 HTML，/products/atlas-carry-on（Atlas Carry-on）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R14、R29（也影响本页 Open Graph）、R35

**默认 V2 · `/products/:slug`、`/products/relaxed-corduroy-shirt` · [StorefrontProductPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontProductPageV2.vue)**

- **原有证据充分。** 首轮 R16、R27、R29、R37、R41、R45 跨到页面数据/真实操作。图库另有本机 Chromium 证据。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L821) · [R14](../../docs/progress/2026-12-10-full-repository-code-review.md#L84) · [R16](../../docs/progress/2026-12-10-full-repository-code-review.md#L86) · [R27](../../docs/progress/2026-12-10-full-repository-code-review.md#L97) · [R29](../../docs/progress/2026-12-10-full-repository-code-review.md#L99) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105) · [R37](../../docs/progress/2026-12-10-full-repository-code-review.md#L107) · [R41](../../docs/progress/2026-12-10-full-repository-code-review.md#L111) · [R45](../../docs/progress/2026-12-10-full-repository-code-review.md#L115)
- **本轮源码。** 有效快照进入默认 V2。仅 live 中已发布且至少一个变体为 active 的商品，或者 fixture 的固定衬衫 slug。按版本和稳定 ID 做运行时校验。加购前再校验 SKU，评价按输入提交，价库存错误可重试，评价失败后的修改仍复用键。冻结 SKU、图库、政策与动作端口已对照。 [routes.ts L106](../../apps/storefront/app/theme-engine/routes.ts#L106) · [routes.ts L122](../../apps/storefront/app/theme-engine/routes.ts#L122) · [StorefrontExperience.vue L117](../../apps/storefront/app/StorefrontExperience.vue#L117) · [StorefrontProductPageV2.vue L282](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontProductPageV2.vue#L282) · [StorefrontProductPageV2.vue L300](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontProductPageV2.vue#L300) · [StorefrontProductPageV2.vue L385](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontProductPageV2.vue#L385)
- **运行证据。** 本地 HEAD 独立生成 live 工件，2 个对应 HTML，/products/atlas-carry-on（Atlas Carry-on）、/products/relaxed-corduroy-shirt（Relaxed corduroy shirt）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/products/relaxed-corduroy-shirt（Relaxed corduroy shirt）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 首轮 Chromium 单图主图测得 76px。
- **发现或待核实项。** R14、R16、R27、R29、R35、R37、R41、R45。另见私有预览评价 405。关联 R58。

**旧版主题 · `/products/:slug?legacy=1` · [FashionStoreProductPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreProductPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L806) · [R14](../../docs/progress/2026-12-10-full-repository-code-review.md#L84) · [R27](../../docs/progress/2026-12-10-full-repository-code-review.md#L97) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。同样按 release 的稳定 ID 复核价格库存。选项、关联商品、评价和购物车由端口驱动。旧页在评价输入变更时换键，目录未验证不会直接授权支付。 [routes.ts L122](../../apps/storefront/app/theme-engine/routes.ts#L122) · [FashionStoreProductPage.vue L176](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreProductPage.vue#L176) · [FashionStoreProductPage.vue L197](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreProductPage.vue#L197) · [FashionStoreProductPage.vue L483](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreProductPage.vue#L483) · [useFashionStoreProductActionPort.ts L96](../../apps/storefront/app/themes/fashion-store/composables/useFashionStoreProductActionPort.ts#L96)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** R14、R27、R35。关联 R61、R58。

### S06 · `/cart`

本页 3 个实现分支，首轮证据充分 1 个。

**基础店面 · `/cart` · [cart.vue](../../apps/storefront/app/pages/cart.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L707) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)
- **本轮源码。** 无体验快照 基础店面。挂载后确保访客购物车。显示加载、接口错误和逐行调整。更新数量和删除透过 owner，只有非空且调整均为目的地变化时可去结账。 [cart.vue L7](../../apps/storefront/app/pages/cart.vue#L7) · [cart.vue L15](../../apps/storefront/app/pages/cart.vue#L15) · [cart.vue L29](../../apps/storefront/app/pages/cart.vue#L29) · [cart.vue L36](../../apps/storefront/app/pages/cart.vue#L36) · [CartSummary.vue L13](../../apps/storefront/app/features/cart/CartSummary.vue#L13)
- **运行证据。** 本地 HEAD 独立生成 base 工件，1 个对应 HTML，/cart（Your bag）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R35（金额格式）

**默认 V2 · `/cart` · [StorefrontCartPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCartPageV2.vue)**

- **原有证据充分。** 首轮 R17/R38 按真实购物车 API、顾客显示及阻断条件复核过。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L818) · [R14](../../docs/progress/2026-12-10-full-repository-code-review.md#L84) · [R17](../../docs/progress/2026-12-10-full-repository-code-review.md#L87) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105) · [R38](../../docs/progress/2026-12-10-full-repository-code-review.md#L108)
- **本轮源码。** 有效快照进入默认 V2。live 读 ownerCart 与冻结商品表，fixture 读本地示例购物车。数量和删除发送相应 action，失败有提示。行级价格库存调整缺展现，只要非空仍能去支付。包邮显示依赖固定阈值。 [StorefrontCartPageV2.vue L59](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCartPageV2.vue#L59) · [StorefrontCartPageV2.vue L105](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCartPageV2.vue#L105) · [StorefrontCartPageV2.vue L147](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCartPageV2.vue#L147) · [StorefrontCartPageV2.vue L283](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCartPageV2.vue#L283) · [service.ts L390](../../apps/api/src/cart/service.ts#L390)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/cart（Bag）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/cart（Bag (3)）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R14、R17、R35、R38

**旧版主题 · `/cart?legacy=1` · [FashionStoreCartPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCartPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L797) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。购物车加载失败给重试，修改数量、移除、清空和估算配送单独处理。登录外的模拟优惠券仅记录预览意图。核对失败和重新加载，购物车金额仍依赖公共币种格式。 [FashionStoreCartPage.vue L160](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCartPage.vue#L160) · [FashionStoreCartPage.vue L197](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCartPage.vue#L197) · [FashionStoreCartPage.vue L261](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCartPage.vue#L261) · [FashionStoreCartPage.vue L300](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCartPage.vue#L300) · [FashionStoreCartPage.vue L390](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCartPage.vue#L390)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** R35。关联 R61。

### S07 · `/checkout`

本页 3 个实现分支，首轮证据充分 1 个。

**基础店面 · `/checkout` · [index.vue](../../apps/storefront/app/pages/checkout/index.vue)**

- **原有证据不足。** 首轮发现 R03/R04，举证主要来自默认 V2，尚未审完该无快照文件。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L709) · [R03](../../docs/progress/2026-12-10-full-repository-code-review.md#L47) · [R04](../../docs/progress/2026-12-10-full-repository-code-review.md#L51) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)
- **本轮源码。** 无体验快照 基础店面。并发读取购物车及防护配置，配置失败要求刷新。地址变动须手动请求运费。收集条款、邮件与配送后创建会话并保存访客令牌、跳转支付。失效会重置验证码。此实现也固定默认美国且每次生成新幂等键。 [index.vue L38](../../apps/storefront/app/pages/checkout/index.vue#L38) · [index.vue L62](../../apps/storefront/app/pages/checkout/index.vue#L62) · [index.vue L75](../../apps/storefront/app/pages/checkout/index.vue#L75) · [index.vue L109](../../apps/storefront/app/pages/checkout/index.vue#L109) · [index.vue L139](../../apps/storefront/app/pages/checkout/index.vue#L139)
- **运行证据。** 本地 HEAD 独立生成 base 工件，1 个对应 HTML，/checkout（Where should it go?）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R03、R04、R35

**默认 V2 · `/checkout` · [StorefrontCheckoutPageV2.vue](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue)**

- **原有证据充分。** 首轮 R03/R04/R13 已定位国家来源、幂等键、购物车加载失败和假成功。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L819) · [R03](../../docs/progress/2026-12-10-full-repository-code-review.md#L47) · [R04](../../docs/progress/2026-12-10-full-repository-code-review.md#L51) · [R08](../../docs/progress/2026-12-10-full-repository-code-review.md#L71) · [R10](../../docs/progress/2026-12-10-full-repository-code-review.md#L80) · [R13](../../docs/progress/2026-12-10-full-repository-code-review.md#L83) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105) · [R49](../../docs/progress/2026-12-10-full-repository-code-review.md#L119) · [R50](../../docs/progress/2026-12-10-full-repository-code-review.md#L120)
- **本轮源码。** 有效快照进入默认 V2。live 挂载恢复地址/配送，另取挑战配置。更新地址报价、选配送、接受条款再发起 hosted session。无购物车时误入 fixture 成功，配置失败被吞掉。会话成功通过父适配器保存访客凭据并跳转。 [StorefrontCheckoutPageV2.vue L139](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue#L139) · [StorefrontCheckoutPageV2.vue L153](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue#L153) · [StorefrontCheckoutPageV2.vue L174](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue#L174) · [StorefrontCheckoutPageV2.vue L187](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue#L187) · [StorefrontCheckoutPageV2.vue L238](../../apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue#L238) · [StorefrontExperience.vue L157](../../apps/storefront/app/StorefrontExperience.vue#L157)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/checkout（Checkout）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/checkout（Checkout）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 未触发外部付款。
- **发现或待核实项。** R03、R04、R08、R10、R13、R35、R49、R50

**旧版主题 · `/checkout?legacy=1` · [FashionStoreCheckoutPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue)**

- **原有证据不足。** 首轮对比过国家选项，未逐步核对旧界面的地址指纹、报价重试和会话键。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L798) · [R04](../../docs/progress/2026-12-10-full-repository-code-review.md#L51) · [R08](../../docs/progress/2026-12-10-full-repository-code-review.md#L71) · [R10](../../docs/progress/2026-12-10-full-repository-code-review.md#L80) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105) · [R49](../../docs/progress/2026-12-10-full-repository-code-review.md#L119) · [R50](../../docs/progress/2026-12-10-full-repository-code-review.md#L120)
- **本轮源码。** 同一有效快照，客户端 query legacy=1 或 true 选择旧 registry。SSG 不按 query 另建 HTML，禁用 JS 时仍见默认静态页。账单/另送地址生成指纹并延迟重算，需购物车可结账、配送方式及挑战。配置或购物车失败分别展示，运费失败可重试。创建会话同样每次新键。模拟订单只记录意图。 [FashionStoreCheckoutPage.vue L119](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue#L119) · [FashionStoreCheckoutPage.vue L253](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue#L253) · [FashionStoreCheckoutPage.vue L304](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue#L304) · [FashionStoreCheckoutPage.vue L336](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue#L336) · [FashionStoreCheckoutPage.vue L462](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue#L462) · [FashionStoreCheckoutPage.vue L901](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue#L901)
- **运行证据。** 本轮在 live 工件中直接打开此旧版查询，等待旧组件实际挂载。页面仍保留 V2 壳标识，见 R61。本项只验证切换与渲染，表单、筛选及支付行为按源码核对。
- **发现或待核实项。** R04、R08、R10、R35、R49、R50。关联 R61。

### S08 · `/checkout/complete`

本页 1 个实现分支，首轮证据充分 0 个。 分支均已补查。

**平台共用页面 · `/checkout/complete` · [complete.vue](../../apps/storefront/app/pages/checkout/complete.vue)**

- **原有证据不足。** 首轮实际测过返回状态机，但未核对 session_id 与持久化凭据是否属于同一支付。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L708)
- **本轮源码。** 三模式共用。挂载只读当前标签的最新订单凭据，取消读一次，成功回跳间隔轮询。服务端确认后才给订单链接并刷新购物车，失败可重试。刷新失败仍保留订单入口。旧回跳未联系到原支付会话。 [complete.vue L81](../../apps/storefront/app/pages/checkout/complete.vue#L81) · [complete.vue L100](../../apps/storefront/app/pages/checkout/complete.vue#L100) · [complete.vue L131](../../apps/storefront/app/pages/checkout/complete.vue#L131) · [complete.vue L170](../../apps/storefront/app/pages/checkout/complete.vue#L170) · [session.ts L32](../../apps/storefront/app/features/checkout/session.ts#L32) · [session.ts L41](../../apps/api/src/payments/session.ts#L41)
- **运行证据。** 本地 Chromium 用同一返回地址、模拟两笔订单数据切换同标签保存的凭据，实际查询、付款状态和可见订单号随之切换，见 R51。三种静态工件均打开过返回页。
- **发现或待核实项。** 新增，回到 A 的支付返回 URL 会使用同标签较新的 B 凭据，可能声称 A 已付款并展示 B 的订单号（建议 P1）。 私有支付回跳受 Strict cookie 影响。关联 R59、R51。

### S09 · `/orders/:token`

本页 1 个实现分支，首轮证据充分 0 个。 分支均已补查。

**平台共用页面 · `/orders/:token`、`/orders/access` · [\[token\].vue](../../apps/storefront/app/pages/orders/%5Btoken%5D.vue)**

- **原有证据不足。** 首轮核对过平台和 Worker 分派，未对照真实预览静态清单及有效授权后的直接进入。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L712) · [R35](../../docs/progress/2026-12-10-full-repository-code-review.md#L105)
- **本轮源码。** 公开/无快照构建仅生成 access 壳，公开 Worker 内部重写 token 路径，不改浏览器 URL。挂载读取实际 token，切 token 时废弃旧响应。404 与临时失败区分，pending 可重查，paid 逐行展示。授权 live 预览同样提供订单 API 和回跳页，但静态目录缺订单壳且 Worker 不重写，直接打开/刷新或分享订单路径返回 404。 [\[token\].vue L23](../../apps/storefront/app/pages/orders/%5Btoken%5D.vue#L23) · [\[token\].vue L49](../../apps/storefront/app/pages/orders/%5Btoken%5D.vue#L49) · [\[token\].vue L83](../../apps/storefront/app/pages/orders/%5Btoken%5D.vue#L83) · [\[token\].vue L119](../../apps/storefront/app/pages/orders/%5Btoken%5D.vue#L119) · [order-assets.ts L2](../../apps/storefront/worker/order-assets.ts#L2) · [resolve-prerender-routes.ts L6](../../apps/storefront/scripts/resolve-prerender-routes.ts#L6) · [preview-access.ts L701](../../apps/storefront/worker/preview-access.ts#L701)
- **运行证据。** 本机 Chromium 打开基础店面的 /orders/access 静态壳。live 和 fixture 两类预览的产物目录均缺该壳。私有预览按路径读取工件的分支与公开 Worker 的订单重写已核对。
- **发现或待核实项。** R35。新增，授权私有预览的订单链接刷新或直接打开失败（建议 P2）。关联 R57。

### S10 · `/policies/:slug`

本页 1 个实现分支，首轮证据充分 1 个。

**平台共用页面 · `/policies/:slug` · [\[slug\].vue](../../apps/storefront/app/pages/policies/%5Bslug%5D.vue)**

- **原有证据充分。** 首轮核对过正式/基础目录选择和静态政策校验 tests/generation。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L713)
- **本轮源码。** 共用平台页，live 选择冻结 release，否则读取基础目录。按 slug 找具体条款，缺件返回 404。展示生效日、各节正文及可选政策链接，无写操作。Fixture 预览没有静态政策产物。 [\[slug\].vue L14](../../apps/storefront/app/pages/policies/%5Bslug%5D.vue#L14) · [\[slug\].vue L18](../../apps/storefront/app/pages/policies/%5Bslug%5D.vue#L18) · [\[slug\].vue L67](../../apps/storefront/app/pages/policies/%5Bslug%5D.vue#L67) · [resolve-prerender-routes.ts L36](../../apps/storefront/scripts/resolve-prerender-routes.ts#L36) · [generation.test.ts L235](../../apps/storefront/tests/generation.test.ts#L235)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/policies/returns（Returns policy）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。 本地 HEAD 独立生成 base 工件，1 个对应 HTML，/policies/shipping（Shipping policy）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S11 · `/about`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/about` · [FashionStoreAboutPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreAboutPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L794)
- **本轮源码。** 仅 fixture 预览的关于页面。About、故事、轮播及手风琴读 fixture，无外部写入。 [FashionStoreContentPage.vue L59](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L59) · [FashionStoreAboutPage.vue L24](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreAboutPage.vue#L24) · [content-presentation.ts L141](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L141)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/about（About/01/02/03/04）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/about` · [FashionStoreContentState.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L802)
- **本轮源码。** live 的关于入口。V2/legacy 共用内容注册。若该保留路径匹配冻结 Page 文档，文档优先，否则读编辑标题与正文。默认正文被替换为虚构商家 Northline Apparel Studio 与产品描述。 [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreContentPage.vue L75](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L75) · [composer.ts L1254](../../apps/storefront/app/theme-engine/composer.ts#L1254) · [composer.ts L1413](../../apps/storefront/app/theme-engine/composer.ts#L1413) · [FashionStoreContentState.vue L50](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue#L50)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/about（About us）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 新增，目录无商家定制关于文案时，硬编码别家商号和材质承诺（建议 P2）。关联 R56。

### S12 · `/account`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/account` · [FashionStoreAccountPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreAccountPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L795)
- **本轮源码。** 仅 fixture 预览的账户页面。两个表单本地验证后提示尚未开放，不向认证 API 提交。 [FashionStoreContentPage.vue L59](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L59) · [FashionStoreAccountPage.vue L19](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreAccountPage.vue#L19) · [content-presentation.ts L141](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L141)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/account（My account）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/account` · [FashionStoreContentState.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L802)
- **本轮源码。** live 的账户入口。V2/legacy 共用内容注册。冻结配置决定说明，展示账户不可用以及访客购物/订单恢复入口。不支持顾客登录、注册。 [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreContentPage.vue L75](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L75) · [composer.ts L1254](../../apps/storefront/app/theme-engine/composer.ts#L1254) · [composer.ts L1168](../../apps/storefront/app/theme-engine/composer.ts#L1168)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/account（Account unavailable）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S13 · `/faq`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/faq` · [FashionStoreFaqPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreFaqPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L803)
- **本轮源码。** 仅 fixture 预览的常见问题页面。切分类重置问题，方向键移动栏目，展开答案均为本地。 [FashionStoreContentPage.vue L59](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L59) · [FashionStoreFaqPage.vue L17](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreFaqPage.vue#L17) · [content-presentation.ts L141](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L141)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/faq（FAQs）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/faq` · [FashionStoreContentState.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L802) · [R16](../../docs/progress/2026-12-10-full-repository-code-review.md#L86)
- **本轮源码。** live 的常见问题入口。V2/legacy 共用内容注册。冻结文档优先。默认有标题和文案时生成 populated，额外插入四项固定 FAQ，其中退货期限写死 30 天。政策导航来自 release，可能与固定答案矛盾。 [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreContentPage.vue L75](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L75) · [composer.ts L1254](../../apps/storefront/app/theme-engine/composer.ts#L1254) · [composer.ts L1357](../../apps/storefront/app/theme-engine/composer.ts#L1357) · [FashionStoreContentState.vue L32](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue#L32)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/faq（Frequently asked questions）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** R16 延伸，FAQ 也写死 30 天退货条件。

### S14 · `/contact`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/contact` · [FashionStoreContactPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContactPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L800)
- **本轮源码。** 仅 fixture 预览的联系页面。示例联系表单仅记录本地动作和校验，不对外发送。 [FashionStoreContentPage.vue L59](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L59) · [FashionStoreContactPage.vue L51](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContactPage.vue#L51) · [content-presentation.ts L141](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L141)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/contact（Contact）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/contact` · [FashionStoreLiveContactPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreLiveContactPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L804)
- **本轮源码。** live 的联系入口。V2/legacy 共用内容注册。优先处理 frozen contact，公开邮箱、电话、场所、社交与服务时段由快照决定。无公开信息显示不可用。仅真实成长联系方式产生链接，正文可来自该路径发布文档。 [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreContentPage.vue L75](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L75) · [composer.ts L1254](../../apps/storefront/app/theme-engine/composer.ts#L1254) · [FashionStoreLiveContactPage.vue L83](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreLiveContactPage.vue#L83) · [FashionStoreLiveContactPage.vue L162](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreLiveContactPage.vue#L162)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/contact（Contact information）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S15 · `/wishlist`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/wishlist` · [FashionStoreWishlistPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreWishlistPage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L809)
- **本轮源码。** 仅 fixture 预览的愿望清单页面。fixture 展示列表，可本地删除，若 action 端口不可用只记预览动作。 [FashionStoreContentPage.vue L59](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L59) · [FashionStoreWishlistPage.vue L31](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreWishlistPage.vue#L31) · [content-presentation.ts L141](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L141)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/wishlist（Wishlist）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/wishlist` · [FashionStoreContentState.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L802)
- **本轮源码。** live 的愿望清单入口。V2/legacy 共用内容注册。当前 live 不持久化收藏，展示不可用说明与发布的恢复商品。无商品时继续购物。 [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreContentPage.vue L75](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L75) · [composer.ts L1254](../../apps/storefront/app/theme-engine/composer.ts#L1254) · [composer.ts L1303](../../apps/storefront/app/theme-engine/composer.ts#L1303) · [content-presentation.ts L155](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L155)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/wishlist（Wishlist）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S16 · `/magazine`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/magazine` · [FashionStoreMagazinePage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreMagazinePage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L805)
- **本轮源码。** 仅 fixture 预览的杂志页面。固定文章卡与分页表现，分页按钮不请求后台。 [FashionStoreContentPage.vue L59](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L59) · [FashionStoreMagazinePage.vue L22](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreMagazinePage.vue#L22) · [content-presentation.ts L141](../../apps/storefront/app/themes/fashion-store/contracts/content-presentation.ts#L141)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/magazine（Magazine）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/magazine` · [FashionStoreContentState.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentState.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L802)
- **本轮源码。** live 的杂志入口。V2/legacy 共用内容注册。读取冻结 article 列表/封面与真实发布地址。零文章时按配置显示说明及继续购物入口。 [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreContentPage.vue L75](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L75) · [composer.ts L1254](../../apps/storefront/app/theme-engine/composer.ts#L1254) · [composer.ts L1344](../../apps/storefront/app/theme-engine/composer.ts#L1344)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/magazine（Magazine）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S17 · `/magazine/:slug`

本页 2 个实现分支，首轮证据充分 0 个。 分支均已补查。

**演示内容 · `/magazine/marketing-tips-and-tricks` · [FashionStoreArticlePage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreArticlePage.vue)**

- **原有证据不足。** 首轮仅审到组件/断言片段，没有把该入口的路由、读写和恢复连在一起。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L796)
- **本轮源码。** 只有 fixture 把该地址固定为源样式文章。评论表单只做本地校验，分享/导航为示例动作。live 同一 slug 仅在 release 明确发布同一篇 Article 时才按另一分支生成。 [page-contracts.ts L167](../../apps/storefront/app/themes/fashion-store/page-contracts.ts#L167) · [FashionStoreContentPage.vue L40](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L40) · [FashionStoreArticlePage.vue L30](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreArticlePage.vue#L30) · [FashionStoreArticlePage.vue L421](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreArticlePage.vue#L421)
- **运行证据。** 本地 HEAD 独立生成 fixture 工件，1 个对应 HTML，/magazine/marketing-tips-and-tricks（Marketing tips and tricks for your creative website.）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

**冻结商家目录 · `/magazine/:slug` · [FashionStoreReleasedContentPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreReleasedContentPage.vue)**

- **原有证据不足。** 首轮有已发布内容路由/SEO单测与冻结记录读取，但未逐条核对页面渲染与工件。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L807)
- **本轮源码。** 仅 schema-v3 live 已发布 Article。按冻结 record.route 完整匹配，再取 slug 和内容类型。段落/标题/媒体/链接只读，缺文档 404。具体记录仅作为同一模板样本，不按内容数重复算页面。 [routes.ts L72](../../apps/storefront/app/theme-engine/routes.ts#L72) · [routes.ts L139](../../apps/storefront/app/theme-engine/routes.ts#L139) · [composer.ts L1187](../../apps/storefront/app/theme-engine/composer.ts#L1187) · [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreReleasedContentPage.vue L31](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreReleasedContentPage.vue#L31)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/magazine/released-notes（Released notes）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S18 · `/pages/:slug`

本页 1 个实现分支，首轮证据充分 0 个。 分支均已补查。

**冻结商家目录 · `/pages/:slug` · [FashionStoreReleasedContentPage.vue](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreReleasedContentPage.vue)**

- **原有证据不足。** 首轮有已发布内容路由/SEO单测与冻结记录读取，但未逐条核对页面渲染与工件。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L807)
- **本轮源码。** 仅 schema-v3 live 已发布 Page。按冻结 record.route 完整匹配，再取 slug 和内容类型。段落/标题/媒体/链接只读，缺文档 404。具体记录仅作为同一模板样本，不按内容数重复算页面。 [routes.ts L72](../../apps/storefront/app/theme-engine/routes.ts#L72) · [routes.ts L139](../../apps/storefront/app/theme-engine/routes.ts#L139) · [composer.ts L1187](../../apps/storefront/app/theme-engine/composer.ts#L1187) · [FashionStoreContentPage.vue L48](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreContentPage.vue#L48) · [FashionStoreReleasedContentPage.vue L31](../../apps/storefront/app/themes/fashion-store/components/pages/FashionStoreReleasedContentPage.vue#L31)
- **运行证据。** 本地 HEAD 独立生成 live 工件，1 个对应 HTML，/pages/released-story（Released story）。本轮 Chromium 已打开相应工件并核对首屏标题。业务动作的证据限于另列的测试。
- **发现或待核实项。** 无新发现

### S19 · 404 与未知路径

本页 1 个实现分支，首轮证据充分 0 个。 分支均已补查。

**平台共用页面 · `/:pathMatch(.*)*` · [\[...slug\].vue](../../apps/storefront/app/pages/%5B...slug%5D.vue)**

- **原有证据不足。** 首轮按文件读了 catch-all，未把框架错误组件、主题错误、静态 404 与私有授权错误分别辨认。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L706)
- **本轮源码。** 纯 Nuxt 明确置 HTTP 404 后渲染 StorefrontError。有快照时未知页服务端 throw 404，客户端选用 showError。静态托管由 finalize-static 生成可返回首页且不可索引的 404，移除 SPA 200。私有缺资产另返回普通文本 404。 [\[...slug\].vue L5](../../apps/storefront/app/pages/%5B...slug%5D.vue#L5) · [StorefrontExperience.vue L373](../../apps/storefront/app/StorefrontExperience.vue#L373) · [error.vue L15](../../apps/storefront/app/error.vue#L15) · [finalize-static.ts L6](../../apps/storefront/scripts/finalize-static.ts#L6) · [preview-access.ts L709](../../apps/storefront/worker/preview-access.ts#L709)
- **运行证据。** 三种生成物各有 404.html、均无 200.html。三次 Chromium 打开对应测试服务的 404，均得到 HTTP 404 和可见标题。
- **发现或待核实项。** 无新发现

## 不单独计入页面总数的入口

### X01 · 后台重定向与备用诊断

根路径跳转到首页，历史编辑链接保留查询和片段。Dashboard 的 `#setup-guide` 跳到已有的 `/welcome`。本基线路由配置有效。损坏配置时才可能显示整页路由诊断。同一分支引用的未挂载 NotFoundPage、开发模板示例和 `templates/` 下的上游 HTML 均未计入实际页面。 [dashboard-page.tsx L219](../../apps/admin/src/pages/dashboard/dashboard-page.tsx#L219) · [router.tsx L164](../../apps/admin/src/routes/router.tsx#L164)

- **原有证据不足。** 原覆盖清单记为“会话、登录和恢复真实调用链”。原记录泛称会话登录恢复。没有逐一明确 index、wildcard 以及历史主题路由如何转发。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L292)
- **本轮源码。** 非展示页的路由控制。根路径登录后转 /dashboard，找不到路径先转根。历史主题编辑链接转 /storefront/editor/:draftId 并保留 query 和 hash。配置中标记 * 的 NotFoundPage 及 /template、/dev 不在 merchantRoutes。此项不计业务页面。 [router.tsx L79](../../apps/admin/src/routes/router.tsx#L79) · [router.tsx L90](../../apps/admin/src/routes/router.tsx#L90) · [router.tsx L145](../../apps/admin/src/routes/router.tsx#L145) · [router.tsx L150](../../apps/admin/src/routes/router.tsx#L150) · [router.tsx L157](../../apps/admin/src/routes/router.tsx#L157)
- **运行证据。** 本轮静态核对，未单独运行该状态或跳转。 上轮仅有静态路由/组件记录，未获得该完整状态独立运行的结果。
- **发现或待核实项。** 无

- **原有证据不足。** 原覆盖清单记为“逐文件检查短模块的配置、导出与运行行为”。原清单只有短模块通用说明，未把组件连接至无效路由表对应的整页状态。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L342)
- **本轮源码。** 仅路由定义缺字段/重复键/重复路径触发，显示原因及回首页。此时只挂载无效配置的 * 路由，因此切回根路径仍呈现同一诊断，需修复路由配置。基线有效配置不进入此页。 [route-error-boundary.tsx L13](../../apps/admin/src/shared/components/route-error-boundary.tsx#L13) · [route-error-boundary.tsx L22](../../apps/admin/src/shared/components/route-error-boundary.tsx#L22) · [router.tsx L22](../../apps/admin/src/routes/router.tsx#L22) · [router.tsx L64](../../apps/admin/src/routes/router.tsx#L64) · [router.tsx L164](../../apps/admin/src/routes/router.tsx#L164)
- **运行证据。** 本轮静态核对，未单独运行该状态或跳转。 上轮仅有静态路由/组件记录，未获得该完整状态独立运行的结果。
- **发现或待核实项。** 无

### X02 · `/sitemap.xml`、`/sitemap-products.xml`、`/sitemap-collections.xml`、`/sitemap-pages.xml`、`/robots.txt`

共享的非页面入口。[prepare-release.ts](../../apps/storefront/scripts/prepare-release.ts)。

- **原有证据不足。** 首轮做过生成/源清单对照，没有核对 schema-v3 已发布 CMS 路由是否进入 Sitemap。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1203)
- **本轮源码。** 搜索引擎发现入口，按目的合并为一个辅助面。商品和系列按 release 列表生成，页面子图只枚举首页和政策。公开索引的 /pages/:slug 与 /magazine/:slug 已有冻结记录及独立 HTML，仍遗漏于此子图。robots 屏蔽 checkout/orders 并声明 index。 [prepare-release.ts L235](../../apps/storefront/scripts/prepare-release.ts#L235) · [prepare-release.ts L244](../../apps/storefront/scripts/prepare-release.ts#L244) · [prepare-release.ts L258](../../apps/storefront/scripts/prepare-release.ts#L258) · [routes.ts L72](../../apps/storefront/app/theme-engine/routes.ts#L72) · [StorefrontExperience.vue L277](../../apps/storefront/app/StorefrontExperience.vue#L277)
- **运行证据。** 同一实际 live 工件有四个 /pages 和一个 /magazine 文章。XML 中只有首页和 7 个 policy。该生成器无 public/preview 区分。未测真实搜索收录。 公开 theme 的索引控制亦据 StorefrontExperience.vue:277 核对。
- **发现或待核实项。** 新增，发布的 CMS 页面和文章未进入站点地图（建议 P2）。关联 R60。

### X03 · `<release.redirects[].from>`

共享的非页面入口。[prepare-release.ts](../../apps/storefront/scripts/prepare-release.ts)。

- **原有证据充分。** 首轮有 301 与生成矩阵测试，覆盖了 old slug 与新内容路由的分离。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1203)
- **本轮源码。** 每个发布版本的旧 slug 生成一行 301。不多计为若干业务页面。公开资产与本地 serve-static 遵循 _redirects。私有 R2 读取仅按工件路径取文件，不执行该文件的规则。 [prepare-release.ts L115](../../apps/storefront/scripts/prepare-release.ts#L115) · [prepare-release.ts L262](../../apps/storefront/scripts/prepare-release.ts#L262) · [serve-static.ts L89](../../apps/storefront/scripts/serve-static.ts#L89) · [preview-access.ts L701](../../apps/storefront/worker/preview-access.ts#L701) · [generation.test.ts L99](../../apps/storefront/tests/generation.test.ts#L99)
- **运行证据。** 当前 base 工件确定包含 /products/carry-on → /products/atlas-carry-on 301，三种输入构建已完成。
- **发现或待核实项。** 无新发现

### X04 · `/.well-known/shoppp-release`、`/.well-known/shoppp-release/catalog`

共享的非页面入口。[index.ts](../../apps/storefront/worker/index.ts)。

- **原有证据充分。** 首轮已经核对 marker、catalog digest、public API 版本头及 503 降级，并执行本地 publication 单测。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1279)
- **本轮源码。** 机器读的发布身份观察入口。只允许 GET，回传部署 worker 版本，按需对原始目录字节重算 SHA-256 并比 releaseId。旧工件缺标识返回 404，上游目录不一致返回 503。直接静态 __shoppp-release.json、__shoppp-catalog.json 属 backing artifacts。 [index.ts L37](../../apps/storefront/worker/index.ts#L37) · [index.ts L75](../../apps/storefront/worker/index.ts#L75) · [index.ts L93](../../apps/storefront/worker/index.ts#L93) · [prepare-release.ts L132](../../apps/storefront/scripts/prepare-release.ts#L132)
- **运行证据。** 首轮 publication 单测和本地 503 对照。三种本地新增工件均不是已部署公共 Worker。
- **发现或待核实项。** 无新发现

### X05 · `/api/*（公开店面同源桥）`

共享的非页面入口。[index.ts](../../apps/storefront/worker/index.ts)。

- **原有证据充分。** 首轮沿顾客查询/购物车/订单、身份绑定和失败分派核实并运行测试。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1279) · [R28](../../docs/progress/2026-12-10-full-repository-code-review.md#L98)
- **本轮源码。** 剥离 /api 前缀，真实版本 marker 存在时覆写 release 标识/目录摘要后转 API。工件服务暂时失效会误走兼容通道。此辅助面不重复计入具体商品、付款、订单页面。 [index.ts L18](../../apps/storefront/worker/index.ts#L18) · [index.ts L40](../../apps/storefront/worker/index.ts#L40) · [index.ts L56](../../apps/storefront/worker/index.ts#L56) · [index.ts L63](../../apps/storefront/worker/index.ts#L63)
- **运行证据。** 首轮内存 Worker 注入 ASSETS 503，确实向 API 转发了无版本请求。
- **发现或待核实项。** R28

### X06 · `/__preview/session`、`/__preview/context`

共享的非页面入口。[preview-access.ts](../../apps/storefront/worker/preview-access.ts)。

- **原有证据不足。** 首轮复核过私有授权/会话路由和现有 Worker 用例。未核对浏览器从外部支付页返回时携带 cookie 的条件。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1281)
- **本轮源码。** 受保护的私有入口。会话接收受信操作端的 grant，成功只跳转 / 并设 host cookie。已授权用户可读取版本上下文。无会话返回 401，过期/撤销 403，上游异常 503。不是商家编辑器或顾客登录页。 [preview-access.ts L564](../../apps/storefront/worker/preview-access.ts#L564) · [preview-access.ts L618](../../apps/storefront/worker/preview-access.ts#L618) · [preview-access.ts L655](../../apps/storefront/worker/preview-access.ts#L655) · [preview-access.ts L678](../../apps/storefront/worker/preview-access.ts#L678) · [wrangler.jsonc L148](../../apps/api/wrangler.jsonc#L148)
- **运行证据。** 已按源码核对预览会话的建立、错误响应、Cookie 属性及本项目托管支付的回跳目的地。此行不计一次真实支付验收。
- **发现或待核实项。** 新增，预览 cookie 的 SameSite=Strict 会挡住顾客从托管支付站点回到私有预览的首次导航（建议 P2）。关联 R59。

### X07 · `/<artifact-path>（已授权的私有页面或资产）`、`/api/*（私有购物桥）`

共享的非页面入口。[preview-access.ts](../../apps/storefront/worker/preview-access.ts)。

- **原有证据不足。** 首轮已检查原始资产、API 白名单和订单查询，未与下单后打开的订单页面及商品评价表单相互核对。 [首轮文件记录](../../docs/progress/2026-12-10-full-repository-code-review-coverage.tsv#L1281)
- **本轮源码。** 同一授权前缀提供 HTML、JS、CSS。允许 GET/HEAD，HTML 含安全头，缺文件 404。购物代理按 route+method 白名单，只透传相应的凭据。私有预览存在可提交评价表单，现有白名单却无 POST reviews。live 订单 API 可读但没有直接打开 token 路由的静态壳。 [preview-access.ts L384](../../apps/storefront/worker/preview-access.ts#L384) · [preview-access.ts L408](../../apps/storefront/worker/preview-access.ts#L408) · [preview-access.ts L512](../../apps/storefront/worker/preview-access.ts#L512) · [preview-access.ts L701](../../apps/storefront/worker/preview-access.ts#L701) · [useFashionStoreProductActionPort.ts L85](../../apps/storefront/app/themes/fashion-store/composables/useFashionStoreProductActionPort.ts#L85) · [use-commerce-api.ts L63](../../apps/storefront/app/composables/use-commerce-api.ts#L63)
- **运行证据。** 订单壳缺失已经生成物核查。评价表单可见性与私有代理允许的合法方法按源码对照。
- **发现或待核实项。** 新增，私有预览显示评价表单，但每次提交固定 405。另见订单页私有预览 404。关联 R58。

## 实际打开的静态工件

每个路径是一个具体样本。相同业务页的商品、政策、查询变体与同一工件的 404 均依前述口径计数。动态订单的真实 token 路径使用按需读取的订单壳。

- **基础店面，19 次。** `/`、`/404.html`、`/cart/`、`/checkout/`、`/checkout/complete/`、`/collections/travel-essentials/`、`/orders/access/`、`/policies/contact/`、`/policies/cookies/`、`/policies/privacy/`、`/policies/returns/`、`/policies/shipping/`、`/policies/terms/`、`/products/atlas-carry-on/`、`/products/crewneck-sweatshirt-03/`、`/products/relaxed-corduroy-shirt/`、`/products/skinny-trousers-04/`、`/products/textured-sweater-01/`、`/products/traveller-shirt-02/`。
- **主题演示目录，17 次。** `/`、`/404.html`、`/about/`、`/account/`、`/cart/`、`/checkout/`、`/checkout/complete/`、`/collections/`、`/contact/`、`/faq/`、`/magazine/`、`/magazine/marketing-tips-and-tricks/`、`/products/relaxed-corduroy-shirt/`、`/shop/`、`/shop/no-sidebar/`、`/shop/right-sidebar/`、`/wishlist/`。
- **主题冻结商家目录，34 次。** `/`、`/404.html`、`/about/`、`/account/`、`/cart/`、`/checkout/`、`/checkout/complete/`、`/collections/`、`/collections/travel-essentials/`、`/contact/`、`/faq/`、`/magazine/`、`/magazine/released-notes/`、`/pages/boundary-document/`、`/pages/cardinality-boundary/`、`/pages/released-story/`、`/pages/text-boundary/`、`/policies/contact/`、`/policies/cookies/`、`/policies/live-preview-policy-proof/`、`/policies/privacy/`、`/policies/returns/`、`/policies/shipping/`、`/policies/terms/`、`/products/atlas-carry-on/`、`/products/crewneck-sweatshirt-03/`、`/products/relaxed-corduroy-shirt/`、`/products/skinny-trousers-04/`、`/products/textured-sweater-01/`、`/products/traveller-shirt-02/`、`/shop/`、`/shop/no-sidebar/`、`/shop/right-sidebar/`、`/wishlist/`。
