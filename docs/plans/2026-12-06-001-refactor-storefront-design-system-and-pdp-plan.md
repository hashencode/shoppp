---
title: Shoppp Storefront Design System & PDP Modernization Plan
type: refactor
date: 2026-12-06
topic: storefront-design-system-and-pdp
execution: engineering
plan_role: independent
upstream_authority: none (bounded storefront UI/UX refactor; does not alter REL candidate scope or master product sequence)
current_unit: U5
---

# Shoppp C 端设计系统重构与商品详情页样板间计划

## 1. 背景与边界

- **计划性质**：独立有界重构计划（Independent Bounded Plan）。不改变 `docs/plans/2026-08-13-001-refactor-shoppp-product-master-plan.md` 中的产品顺序、`REL` 发布准备状态或候选模板矩阵。
- **核心目标**：
  1. 清理当前 C 端（`apps/storefront`）在样式、逻辑、表述上的 P0/P1 信任隐患与模板债务；
  2. 吸收 **Apple 的结构克制 + Fellow 的现代 DTC 转化力 + COS 的画廊留白与排印**，沉淀 Shoppp C 端专属的设计规范（`apps/storefront/DESIGN.md`）与统一 Design Tokens；
  3. 以**商品详情页（PDP）**为首个样板间完成重构与视觉/交互验收，再按阶段推广至购物袋/结账、首页与列表页。
- **兼容性边界**：保留现有 Live Commerce API、主题编辑器（Editor Mode）能力与无障碍底座；对历史 Crafto 像素对齐测试（`source-parity`），在对应页面切换至新设计系统后同步更新为新设计系统的契约测试。

---

## 2. 执行检查点（Execution Checkpoint）

| 单元 | 阶段 | 状态 | 说明 |
| --- | --- | --- | --- |
| `U1` | C 端全站体检清单（样式/逻辑/表述） | `done` | 已完成代码级走查并沉淀至本计划第 3 节 |
| `U2` | 起草 C 端 `DESIGN.md` 与 Token 映射方案 | `done` | 已锁定 `Bag / Add to bag`、微圆角 `6px–8px`，并同步 `packages/design/tokens.json` 与 `storefront-tokens.css` |
| `U3` | P0 止血修复（假交互、校验冲突、文案穿帮） | `done` | 已修复账户页校验冲突与静默提交、结账页工程文案、默认 `"Lifestyle"` 品牌回退、列表页硬编码分页 |
| `U4` | 样板间：重构商品详情页（PDP）与购物袋抽屉 | `done` | 已完成 PDP V2 + Bag 抽屉、主图无裁切适配、左右分离滚动、暖金评分与纯 GPU 动效打磨 |
| `U5` | 横向推广（Header / Home / Shop / Bag / Checkout V2） | `done` | 已移除顶栏社交挂件并突出 `Bag` 主焦点；完成 `StorefrontCollectionPageV2`（无侧边栏抽屉 / 有侧边栏不重复）、`HomeHeroV2` / `HomeProductsV2`（去跑马灯）、`StorefrontCartPageV2`、`StorefrontCheckoutPageV2` 并统一接入 `redesign-registry.ts`（均保留 `?legacy=1` 一键回退） |

- **当前单元**：`U5`（核心链路全部完成并验证通过，待用户逐页审核）
- **下一步动作**：用户在本地逐页验收 `/`、`/collections`、`/shop`、`/products/...`、`/cart`、`/checkout`，确认后可按需清理历史 `integration.css`。

---

## 3. 阶段 1 产出：C 端全站体检清单（样式 / 逻辑 / 表述）

### P0 — 严重影响买家信任或功能阻断（必须优先修复）

| 编号 | 类别 | 页面 / 文件 | 问题描述 | 建议修复方案 |
| --- | --- | --- | --- | --- |
| `P0-1` | 逻辑 / 信任 | [FashionStoreAccountPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreAccountPage.vue#L18-L24) | 登录与注册表单提交仅递增内部计数器（`loginSubmitCount += 1`），无任何真实请求或提示；`Forget your password?` 只是 `aria-disabled="true"` 的 `<span>`，点了无反应。 | 在 `account: false` 期间不向 C 端暴露假登录/注册页；改为诚实的“访客订单查询（Track Order）”入口或隐藏路由。 |
| `P0-2` | 逻辑 / 校验 | [FashionStoreAccountPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreAccountPage.vue#L75-L86) | 标签为 `Username or email address`、placeholder 为 `Enter your username`，但输入框是 `type="email"`，用户输入用户名会被浏览器直接拦截。 | 若保留该页用于预览，统一为 `Email address` + `type="email"`，并修正语法 `"Forgot your password?"`。 |
| `P0-3` | 逻辑 / 信任 | [FashionStoreWishlistPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreWishlistPage.vue#L31-L64) | 心愿单仅在前端内存数组中 `splice`，刷新即丢失；且加购调用的是 preview cart request。 | 在 `wishlist: false` 期间不向 C 端暴露伪持久化心愿单，避免用户收藏后丢失。 |
| `P0-4` | 表述 / 体验 | [FashionStoreProductPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreProductPage.vue#L826-L886) | 当可选商品元数据缺失时，购买区直接向消费者展示多处刺眼的 `"Not available"`（Delivery timing / Shipping & returns / Category / Tags）及 `"Payment methods are not available."`。 | 缺失字段应直接隐藏对应行，或回退到店铺级真实履约文案；从购买区移除 WooCommerce 式的 `Category / Tags` 噪音。 |
| `P0-5` | 表述 / 合规 | [active-experience.ts](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/generated/active-experience.ts#L118) | 面向 C 端的政策文本中包含写给商家的内部待办提示：`"The merchant's approved legal name, address, and market-specific contact details must be published before production commerce is enabled."`。 | 将内部待办提示移出 C 端展示层，改为由发布校验（Pre-flight Check）拦截图纸级缺失，展示层仅呈现面向消费者的真实支持渠道。 |
| `P0-6` | 表述 / 品牌 | [FashionStoreHeader.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/shared/FashionStoreHeader.vue#L60-L62)、[FashionStoreFooter.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/shared/FashionStoreFooter.vue#L50-L52)、[pages/index.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/pages/index.vue#L9-L27) | 品牌身份多处打架：Header/Footer 默认回退名为 `"Lifestyle"`，根页面写着 `"Shoppp — Objects for moving well / GO FAR. PACK LIGHT."`，目录内又混有 `demo-decor-store-*` 资源。 | 统一从单一站点品牌配置读取品牌名与标语，清理 `"Lifestyle"` 等 Crafto 模板残余默认文案。 |

---

### P1 — 明显拉低高级感与转化效率（随设计系统与样板间重构解决）

| 编号 | 类别 | 页面 / 文件 | 问题描述 | 建议修复方案 |
| --- | --- | --- | --- | --- |
| `P1-1` | 样式 / 架构 | [main.css](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/assets/css/main.css)、[tokens.json](file:///Volumes/Extend/Github/shoppp/packages/design/tokens.json)、[integration.css](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/integration.css) | 3 套色板（青柠绿 `#ccff35`、深青绿 `#0F766E`、Crafto 亮黄 `#fee300`）与 3 套字体（`Outfit`、`Figtree`、`Plus Jakarta Sans`）并存；补丁 CSS 达 2,969 行。 | 落地 `apps/storefront/DESIGN.md`，收敛为单一语义化 Token 体系与 1~2 套字体，逐步淘汰 `integration.css` 补丁。 |
| `P1-2` | 体验 / PDP | [FashionStoreProductPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreProductPage.vue)（71KB / 1704 行） | 单文件过于庞大；桌面端右侧购买区未形成清爽的 Sticky Buy Box；移动端缺少底部吸顶加购栏；加购后仅按钮改字 `"Added · Add another"`，无顺滑抽屉反馈；详情采用传统 4 Tab 而非现代手风琴；`capability-matrix.ts` 声明 `productShare: true` 但 live 模式被隐藏。 | 按 `DESIGN.md` 拆分为 Gallery / BuyBox / AssuranceStrip / DetailsAccordion / StickyMobileBar / RelatedGrid；接入原生 Web Share / 一键复制链接；加购后唤起右侧购物袋抽屉。 |
| `P1-3` | 交互 / 购物袋 | [FashionStoreMiniCart.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/shared/FashionStoreMiniCart.vue#L108-L110) | 迷你购物车是 Hover 下拉菜单，鼠标稍移出即关闭（`handleCartMouseLeave`），且不支持直接改数量或展示免邮进度。 | 升级为右侧滑出抽屉（Slide-over Drawer），支持改数量、删除、免邮进度条和一键直达结账。 |
| `P1-4` | 逻辑 / PLP | [FashionStoreShopPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreShopPage.vue#L150) | 存在硬编码的 `currentPage = ref(2)` 演示分页状态；商品卡片缺少 Hover 切换第二张细节图、颜色圆点预览与 Quick Add 快速加购。 | 清理假分页状态；升级 `ProductCard` 支持 3:4/4:5 锁定画幅、Hover 切图、色板圆点与轻量 Quick Add。 |
| `P1-5` | 表述 / 结账 | [pages/checkout/index.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/pages/checkout/index.vue#L104)、[FashionStoreCheckoutPage.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/pages/FashionStoreCheckoutPage.vue) | 结账页文案偏技术内部视角（`"Availability, price, and delivery are checked again before Stripe opens."`）；且同时存在两套结账实现（根 `pages/checkout` 与主题内 43KB 结账页），表单字段密度过高。 | 统一消费者视角文案；梳理单一结账真相源，采用“左分步表单 + 右吸顶订单摘要”的极简两栏结构，折叠非必填项。 |

---

### P2 — 长期演进与工程洁净度

| 编号 | 类别 | 页面 / 文件 | 问题描述 | 建议修复方案 |
| --- | --- | --- | --- | --- |
| `P2-1` | 架构 / 耦合 | `apps/storefront/app/themes/fashion-store/components/` | `fixture-preview` 与 `live` 分支散落在各大型 Vue 页面模板中，导致任何 UI 改动都要同时维护两套条件渲染。 | 将双模式数据差异完全收口到 Presentation Adapter 层，页面组件只消费统一 ViewModel。 |
| `P2-2` | 性能 / 字体 | [critical.css](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/critical.css)、[FashionStoreDecorHero.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/FashionStoreDecorHero.vue#L17-L28) | 同时预加载并声明 3 套 WebFont，增加首屏网络开销与潜在字体闪烁。 | 收敛至单一现代无衬线字体家族（如 `Inter` 或 `Plus Jakarta Sans` + 系统回退）与可选 1 套轻量衬线展示字。 |
| `P2-3` | 视觉 / 首页 | [FashionStoreMarqueeSection.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/sections/FashionStoreMarqueeSection.vue)、[FashionStoreDecorHomeBody.vue](file:///Volumes/Extend/Github/shoppp/apps/storefront/app/themes/fashion-store/components/home/FashionStoreDecorHomeBody.vue) | 跑马灯、Logo 墙与多帧强动效轮播属于传统模板语言，稀释了画廊式高级感。 | 在 `U5` 阶段用静态/微交互画廊节奏替代高噪音装饰区块。 |
