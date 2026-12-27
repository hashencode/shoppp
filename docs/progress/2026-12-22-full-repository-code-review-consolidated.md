# Shoppp 全仓代码审查整合报告（双审合一总表）

> **基线**：分支 `codex/fix-new-arrival-icon`，提交 `80e741389b6667bfe18af71b7dca55c2ce42c608`（工作区另含 1 处未提交改动 `apps/admin/rsbuild.config.ts` 关闭生产构建 `sourceMap`）。
> **定位说明**：本文件为独立审查整合证据，保留全部原始编号与可追溯映射，**不变更** [产品主计划](../plans/2026-08-13-001-refactor-shoppp-product-master-plan.md) 的产品顺序、当前单元队列、候选范围或 DC/PG 状态。

## 一、整合来源与覆盖基线

本报告将两份完全独立完成的全仓审查去重合并、统一分级：

1. **Codex 全仓及逐页审查（61 项：R01–R61）**
   - [审查计划](../plans/2026-12-10-full-repository-code-review.md)
   - [首轮审查报告（R01–R50）](2026-12-10-full-repository-code-review.md)
   - [逐页审查报告（R51–R61）](2026-12-10-full-repository-page-review.md)
   - [4,482 路径覆盖清单](2026-12-10-full-repository-code-review-coverage.tsv)
   - 强项：本地运行验证（Wrangler 资产路由、Chromium 实测、内存 SQLite 故障注入、全量单测门禁归因）、逐页业务流与并发覆盖检查。
2. **Antigravity 独立全仓盲审（77 项：C-1~5 / H-1~30 / M-1~31 / L-1~5）**
   - 在完全未读取 Codex 报告的前提下，按 `packages/*`、`apps/api`、`apps/admin`、`apps/storefront`、`tools/`、`.github/workflows/`、`e2e/` 分 6 组独立完成全量源码与配置审计并二次核验。
   - 强项：应用安全攻防、CI/CD 阻断与注入风险、数据库触发器与索引性能、契约校验、Worker 安全边界、Admin 无障碍/i18n/缓存与生产包体积治理。

### 整合统计与分级口径

两份报告在核心根因上高度收敛且零事实矛盾（合并为 **28 条双审共认 CR**，涵盖多组同根因条目的归并）。去重合并后共 **104 项**（`CR-001` ~ `CR-104`）：

| 统一级别 | 数量 | 定义 | 来源分布 |
| :--- | :---: | :--- | :--- |
| **P0（阻断级）** | **6** | 核心入口整体不可用、发布必死锁/必败、直接命令注入或明文凭据泄露 | 双审共认 3 · Codex 独有 0 · 盲审独有 3 |
| **P1（高危）** | **39** | 资金/双退/丢单、高危安全绕过/XSS/路径穿越、核心数据一致性破坏、主流程不可用或严重性能/包体缺陷 | 双审共认 15 · Codex 独有 6 · 盲审独有 18 |
| **P2（中危）** | **50** | 局部业务竞态/并发覆盖、重试幂等瑕疵、次级安全/隐私/OOM、无障碍/i18n/SEO、迁移与测试门禁缺口 | 双审共认 9 · Codex 独有 15 · 盲审独有 26 |
| **P3（低危）** | **9** | 防御纵深细节、边界校验、死代码与代码治理建议 | 双审共认 1 · Codex 独有 0 · 盲审独有 8 |
| **合计** | **104** | 覆盖全部 R01–R61 与全部盲审条目（见文末完整追溯表） | 双审共认 28 · Codex 独有 21 · 盲审独有 55 |

### 严重度对齐记录（重合项取较高一侧合理定级）

| 合并编号 | 原始编号 | 原定级 | 统一定级 | 定级依据 |
| :--- | :--- | :--- | :---: | :--- |
| `CR-001` | `R06` / `H-27` | Codex P0 / 盲审 High | **P0** | Codex 用 Wrangler 实测证实不仅报表下载，连 `GET /api/admin/session` 也会被 SPA 首页接管，阻断整个后台入口。 |
| `CR-005` | `R30` / `C-4` | Codex P2 / 盲审 Critical | **P0** | 默认启用 V2 直接阻断 `publication-staging` 与 Fashion U12 两套上线必过 E2E 验收套件。 |
| `CR-013` | `R35` / `M-27` | Codex P1 / 盲审 Medium | **P1** | Codex 实测 JPY 最小单位 1,234 页面展示 ¥12 但 Stripe 扣款 1,234，直接导致展示价与实付价严重不符。 |
| `CR-030` | `R18` / `H-9` | Codex P2 / 盲审 High | **P1** | ≥99 条待发通知时 `UPDATE` 绑定 102 参数必败且 `enqueued_at` 永不更新，造成无限重复入队与后续任务饿死。 |
| `CR-034` | `R57` / `H-13` | Codex P2 / 盲审 High | **P1** | 私有预览结账后点击或刷新 `/orders/:token` 恒返 404，破坏完整交易验收闭环。 |
| `CR-036` | `R27` / `H-16` | Codex P2 / 盲审 High | **P1** | 主题模式下 100% 商品页流量与 SPA 跳转统计被静默丢弃。 |
| `CR-038` | `R37` / `H-18` | Codex P2 / 盲审 High | **P1** | 单图商品在桌面端主图塌陷为 76px 细条（Codex Chromium 1440px 实测确认 76px vs 668px）且违反 ARIA 规范。 |

---

## 二、P0 阻断级问题（6 项 — 必须最先修复）

| 编号 | 来源 | 证据 | 分类 | 位置 | 问题描述、影响与修复方向 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CR-001** | `R06` + `H-27` | 本地 Wrangler 实测 + 代码证实 | 部署/路由阻断 | `apps/admin/wrangler.jsonc:6-11`<br>`apps/admin/worker/index.ts:20`<br>`apps/admin/src/pages/reports/order-report-page.tsx:268-271` | **后台会话与 API 读取被静态 SPA 首页接管。** `not_found_handling: "single-page-application"` 下仅将 `/theme-editor/*` 加入 `run_worker_first`。本地 Wrangler 对照实测证实 `GET /api/admin/session` 与报表导出下载均命中 200 SPA `index.html`，后台刷新恢复会话与导出下载全断。<br>**修复**：在 `wrangler.jsonc` 的 `run_worker_first` 加入 `"/api"`, `"/api/*"`, `"/theme-editor"`；报表导出同步改为 `apiClient` Blob 下载并补资产路由回归测试。 |
| **CR-002** | `R49` + `C-1` | 代码证实 | 安全/数据完整性 | `apps/api/src/middleware/idempotency.ts:21-89`<br>`apps/api/src/http/app.ts:1179-1185,1283-1308`<br>`apps/api/src/index.ts:19-37` | **幂等表 D1 明文落盘顾客令牌、匿名盗取 CartToken、永久缓存 4xx/5xx 且永不过期。** (1) `POST /cart` 与 `POST /checkout/sessions` 将明文 `CartToken` 与访客 `orderAccessToken` 写入 `idempotency_claims.response_body_json`，绕过主表 SHA-256 哈希并泄露进 D1 备份；(2) `POST /cart` 为匿名固定请求体，知晓/猜中 `Idempotency-Key` 即可重放窃取他人 `CartToken`；(3) Hono v4 下下游异常在 `await next()` 前已转为 4xx/5xx，导致瞬时 503/500/429/403 被永久缓存为 `completed` 破坏重试；(4) 从未校验或清理 `expires_at`，重放还丢失 `Cache-Control: private, no-store`。<br>**修复**：禁止通用幂等表缓存明文凭据响应；按 `(scope, actor_key, key)` 隔离；仅缓存 2xx JSON，5xx/429/401/403 删除 claim 允许重试；校验 `expires_at > now` 并在 `scheduled()` 中分批清理，重放保留安全缓存头。 |
| **CR-003** | `C-2` | 代码证实 | CI/发布阻断 | `.github/workflows/deploy.yml:102-105,329-330,471`<br>`tools/verify-release-staging-latency.ts:82-88` | **生产目录发布硬死锁。** `deploy.yml` `preflight` 拒绝 `rehearse_staging_rollback && promote_production` 同时为 `true`，但 `prove-staging` 无条件运行 `verify-release-staging-latency.ts`，而该脚本硬性要求 `CI_GH_STAGING_REHEARSAL === "true"` 且 `CI_GH_PRODUCTION_PROMOTION === "false"`。任何非演练目录部署或升产流程必败。<br>**修复**：仅在显式演练模式（如 `--rehearsal`）下校验这两个开关，解除正常 Staging/Production 发布死锁。 |
| **CR-004** | `C-3` | 代码证实 | CI 阻断 | `.github/workflows/full-validation.yml:115-167` | **`full-validation.yml` 缺失 `bun install`。** `quality` job 在 `clean: true` 检出后未安装工作区依赖即执行 `bun -e 'import { chromium } from "@playwright/test"; ...'` 与 `storefront-publication.ts`，必然在空 `node_modules` 下报 `Cannot find package '@playwright/test'`。<br>**修复**：在 `oven-sh/setup-bun` 后立即添加 `bun install --frozen-lockfile`。 |
| **CR-005** | `R30` + `C-4` | 代码证实 | 上线验收阻断 | `apps/storefront/app/themes/fashion-store/redesign-registry.ts:12-34`<br>`apps/storefront/app/StorefrontExperience.vue:58-60`<br>`e2e/formal-publication-purchase-journey.ts:14-72`<br>`e2e/fashion-store-purchase.spec.ts:107-230` | **Storefront V2 改版默认启用直接阻断全部正式购买验收 E2E。** 两个核心验收套件（`publication-staging` 与 Fashion U12）依赖旧 Crafto 契约（`[data-fashion-store-product]`、`.product-info > h4`、`role="radio"`、`"Add to cart"`、`data-runtime-status='ready'`、`"First name *"`、`"Place order"`），而默认 V2 已全面替换这些 DOM 与交互契约（且自身结账功能尚未补齐，见 `CR-014`）。<br>**修复**：统一默认店面与 E2E 的可访问语义与状态契约，或在 V2 补齐在线结账/验收前先改为显式 opt-in。 |
| **CR-006** | `C-5` | 代码证实 | CI 安全 | `.github/workflows/accept-fashion-staging-u8.yml:101-104,125-137`<br>`.github/workflows/prepare-fashion-staging-u8.yml:84-88,306-324,386-400` | **受保护 Workflow 存在 `${{ inputs.* }}` 命令注入。** 在挂载 `environment: fashion-staging` 密钥与 `id-token: write` 的受保护 job 中，未校验的 `preparation_run_id`、`refresh_artifact_name`、`harness_manifest_digest`、`u12_readiness_*` 直接内联拼接进 Bash 命令。<br>**修复**：所有 `${{ inputs.* }}` 与 `${{ vars.* }}` 一律通过 step `env:` 注入、双引号引用并经严格正则校验后使用。 |

---

## 三、P1 高危问题（39 项）

### A. 资金、订单、支付、退款与结账（11 项）

| 编号 | 来源 | 证据 | 位置 | 问题描述、影响与修复方向 |
| :--- | :--- | :--- | :--- | :--- |
| **CR-007** | `R01` + `H-3` | 本地运行已证实（双笔退款） + 代码证实 | `apps/api/src/refunds/service.ts:45-54,136-217` | **退款查询瞬时失败误标 `failed` 导致重复退款，且存在并发超额退款 TOCTOU。** `createRefund()` 成功后若 `retrieveRefund()` 抛错，`catch` 会将本地退款标记 `failed` 使其移出 `committedRefundAmount()`，允许再次退同一笔钱（Codex 已本地复现双笔 100 最小单位退款）；另无 DB 触发器约束 `SUM(refunds.amount) <= grand_total_amount`。<br>**修复**：支付方返回 `provider_refund_id` 或遇不确定网络错误时绝不标 `failed`，保留 `pending` 并入队对账；增加 SQLite 原子触发器/条件写入约束可退总额。 |
| **CR-008** | `R09` + `H-3` | 代码证实 | `apps/api/src/refunds/service.ts:229-282`<br>`apps/api/src/payments/stripe-adapter.ts:487-493` | **Stripe `pending` 退款永不收敛且永久阻塞取消。** 支付方返回 `pending` 后无 `refund.updated` / `charge.refunded` Webhook 处理，也无定时轮询；真实退款成功后订单状态不更新，且 `cancelOrder` 持续报 `409 order_refund_pending`。<br>**修复**：接入 `refund.updated` Webhook 并补充定时退款状态对账收敛。 |
| **CR-009** | `R02` + `H-4` | 本地运行已证实（0 订单） + 代码证实 | `apps/api/src/payments/reconciliation.ts:102-116,176-192`<br>`apps/api/src/payments/webhook.ts:48-65` | **已付款首次建单失败后 Webhook 重试被短路返 200 导致永久丢单。** 首次建单遇临时 DB 错写入 `last_error_code = 'order_creation_failed'`；Stripe 重试同一 `event.id` 时去重分支仅放行 `provider_reconciliation_failed`，直接返回 200 且不入恢复队列。<br>**修复**：允许 `order_creation_failed` 重试并抛出可重试错误触发恢复队列，验证同一事件重投最终生成且仅生成一张订单。 |
| **CR-010** | `R07` + `H-4` | 本地运行已证实（0 订单） + 代码证实 | `apps/api/src/payments/reconciliation.ts:173-189`<br>`apps/api/src/payments/webhook.ts:53` | **支付已批准但库存预占已过期时静默返回 200（已扣款无订单）。** 命中 `active_reservation_required` 后标记 `reservation_not_active` 并正常返回 200 清理恢复任务，客户已被扣款但既无订单也无自动退款或人工工单。<br>**修复**：为已扣款无法履约场景落盘自动退款或人工介入恢复任务，并在顾客端展示可追踪状态。 |
| **CR-011** | `R08` | 本地运行已证实 | `apps/api/src/cart/service.ts:415`<br>`apps/api/src/payments/session.ts` | **商家变更可发货国家后仍可按旧购物车地址下单。** 购物车保存了美国地址，商家将可发货国家改为仅加拿大后，服务端未按当前商家国家与配送方式重验，仍创建了美国订单。<br>**修复**：在 `createHostedCheckout` 创建会话前强制按当前商家配送区与国家配置重验购物车地址与配送方式。 |
| **CR-012** | `R10` | 代码证实 | `apps/api/src/payments/stripe-adapter.ts:134`<br>`packages/contracts/src/platform.ts:30` | **库存预留 TTL 契约（5–120 分钟）与 Stripe Checkout `expires_at` 30 分钟下限冲突。** 设置 5–29 分钟必然被 Stripe 拒单，默认 30 分钟也缺乏网络和建单耗时余量。<br>**修复**：统一库存预留与 Stripe 会话过期窗口的合法下限与缓冲余量，保持两者生命周期一致。 |
| **CR-013** | `R35` + `M-27` | 本地运行已证实（JPY ¥12 vs 1,234） + 代码证实 | `apps/storefront/app/theme-engine/runtime-commerce.ts:91-97`<br>`apps/storefront/app/utils/seo.ts:56`<br>`apps/api/src/notifications/templates/index.ts:36-39`<br>（另 5 处 Storefront 购物车/结账/商品组件） | **硬编码 `/ 100` 导致零位/三位小数币种展示价与 Stripe 实付价严重不符。** 实测 JPY 最小单位 1,234 页面展示 ¥12，但支付方收到的金额参数为 1,234；三位小数币种（KWD/BHD）会放大 10 倍。<br>**修复**：统一抽取基于 `Intl.NumberFormat(...).resolvedOptions().maximumFractionDigits` 的货币格式化函数，替换店面、SEO 与邮件全部 8 处调用。 |
| **CR-014** | `R03` + `R04` + `R13` + `H-15` | 代码证实 | `apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCheckoutPageV2.vue:47-57,137-200,236-289`<br>`apps/storefront/app/pages/checkout/index.vue:65-95`<br>`apps/storefront/app/features/cart/use-guest-cart.ts:94-185` | **V2 与默认结账页多重高危回归。** (1) V2 `<CheckoutAddress>` 遗漏 `:countries` 只能选美国；(2) V2 `turnstileRequired` 默认 `false` 且配置请求失败被空 `catch` 吞掉；(3) 线上模式 `ownerCart` 为空时提交误显“预览结账成功”；(4) 未选配送方式可提交空 `shippingMethodId`，缺运费/税费汇总与空购物车态；(5) V2 与旧结账页每次重试/回车双击都新生成 `Idempotency-Key` 导致无法取回原会话或重复创建预留；`beginCheckout` 绕过 `clientCartOperationFlights` 串行队列且终态错误不清 `localStorage`。<br>**修复**：按结账输入绑定幂等键直到拿到明确结果或输入变更；表单提交内加全量条件与互斥锁；将 `FashionStoreCheckoutPage.vue` 完整在线结账状态机与国家列表移植至 V2；串行化 `beginCheckout`。 |
| **CR-015** | `R51` | 本地 Chromium 实测 | `apps/storefront/app/pages/checkout/complete.vue:100,131`<br>`apps/storefront/app/features/checkout/session.ts:32` | **同标签两笔结账覆盖本地凭据，较早支付回跳显示另一笔订单。** 先后发起 A、B 两笔结账后 B 覆盖 `sessionStorage`，当 A 未支付而 B 已支付时，回跳到 A 的 URL 却展示 B 的支付成功与订单号。<br>**修复**：将 `sessionStorage` 订单凭据按支付 `session_id` / `attemptId` 映射存储，回跳无法匹配时展示中性恢复入口。 |
| **CR-016** | `H-5` | 代码证实 | `apps/api/src/refunds/service.ts:283`<br>`apps/api/src/orders/cancel.ts:175`<br>`apps/api/src/fulfillment/transitions.ts:134`<br>`apps/api/src/inventory/adjustments.ts:241`<br>`apps/api/src/privacy/service.ts:183`<br>`apps/api/src/security/audit-reason.ts:11-36` | **审计理由校验晚于不可逆业务/财务提交。** 5 个服务均在 Stripe 退款、取消、履约、库存写入或 R2 上传完成后才调用 `recordAuditEvent()`，一旦操作员粘贴含换行符 `\n` 的备注，副作用已永久生效却返回 `422 invalid_audit_reason` 且丢失审计记录。<br>**修复**：在 Zod Schema 层或任何副作用之前执行 `normalizeAuditReason()`，并将 `prepareAuditEvent()` 纳入同一 `db.batch`。 |
| **CR-017** | `H-2` | 代码证实 | `apps/api/src/http/app.ts:1084-1091,1179-1282`<br>`apps/api/src/inventory/reservations.ts:34-116` | **无防护的 `POST /cart/reservations` 允许绕过 Turnstile 锁死全站库存。** `POST /cart`、`POST /cart/lines`、`PUT /cart/shipping` 与 `POST /cart/reservations` 均无验证码、无限流、无 Origin 校验，脚本数秒即可将全站 SKU 库存锁满 30 分钟。<br>**修复**：下线公开独立 `POST /cart/reservations`（`createHostedCheckout` 已自动原子预占）或为其挂载同等 Turnstile + IP 限流 + Origin 守卫，并对 `POST /cart` 加 IP 限流。 |

### B. 安全、鉴权、契约与 Worker 边界（11 项）

| 编号 | 来源 | 证据 | 位置 | 问题描述、影响与修复方向 |
| :--- | :--- | :--- | :--- | :--- |
| **CR-018** | `H-1` | 代码证实 | `apps/api/src/security/rate-limit.ts:15-50`<br>`apps/api/wrangler.jsonc:199-215` | **公共限流可通过伪造 `Authorization` 头完全绕过，且生产缺绑定 fail-open。** `actorKey()` 优先使用客户端可控 `Authorization` 头而非 `CF-Connecting-IP`；`enforceCheckoutRateLimit` 与 `enforceAnalyticsRateLimit` 缺绑定时静默放行；`env.fashion-staging` 缺失 `TRAFFIC_RATE_LIMITER` 与 `ANALYTICS_RATE_LIMITER`。<br>**修复**：公开限流强制基于 `CF-Connecting-IP`（绝不以未校验 `Authorization` 替代 IP 桶），非开发环境缺绑定一律 fail-closed 返回 503。 |
| **CR-019** | `H-6` | 代码证实 | `apps/api/src/content/resources.ts:458-471,520-529`<br>`apps/api/src/storefront-control/backlinks.ts:13-23` | **缺 `navigation.read`/`themes.read` 权限的编辑可绕过内容反链保护。** `backlinks()` 在检查 `if (references.length)` 前就按权限裁剪了导航/主题反链，仅持 `content.write` 的人员可绕过 409 直接归档在线引用的页面/文章。<br>**修复**：与其他域保持一致——先判断原始 `raw.length > 0` 拒绝归档，仅对 409 错误详情做权限过滤。 |
| **CR-020** | `H-7` | 代码证实 | `apps/api/src/media/uploads.ts:35-86`<br>`apps/api/src/catalog/schemas.ts:44`<br>`apps/api/src/catalog/products.ts:250-389` | **`uploadCatalogMedia` 缺魔数校验、键名严格校验与覆盖保护。** 仅信 `Content-Type` 头可传 `.html`/`.svg` 伪装图；无条件 `MEDIA.put` 静默覆盖已有商品图；`decodeURIComponent` 未 `try/catch`；`serveLocalCatalogMedia` 缺 `X-Content-Type-Options: nosniff`；`createProduct` 放行受限前缀与 `..`。<br>**修复**：统一魔数校验与 `catalogAssetKeySchema`、防覆盖写入、加 `nosniff` 与 `try/catch`，并对齐 `createProduct` 校验。 |
| **CR-021** | `H-11` | 代码证实 | `apps/storefront/app/StorefrontExperience.vue:286-297,312-322`<br>`apps/storefront/app/pages/products/[slug].vue:73-93` | **JSON-LD `<script>` 未转义 `</script>` 存在存储型 XSS。** 原始 `JSON.stringify` 直接写入 `innerHTML`，且公开店面 `public/_headers` 无 CSP；商品名称/描述/SKU 含 `</script><script>...` 即可执行任意脚本。<br>**修复**：新增 `serializeJsonLd()` 转义 `<`, `>`, `&`, `\u2028`, `\u2029`。 |
| **CR-022** | `R28` + `H-12` | 本地分派实测 + 代码证实 | `apps/storefront/worker/index.ts:18-22,36-45,56-70`<br>`apps/storefront/wrangler.preview.jsonc:1-25` | **公开 Storefront Worker 无白名单反代全部 `/api/*`，且标记读取异常时未剥离伪造头并放行降级请求。** (1) 暴露 `/api/admin/*`、`/api/internal/*`、`/api/webhooks/*` 于公开店面域；(2) `compiledMarker()` 返回 `null`（或资产读取 503，Codex 已本地验证）时未剥离客户端自带的 `X-Preview-Catalog-Release` / `X-Storefront-Catalog-Release`，反而无版本头直接透传；(3) staging 预览环境 `wrangler.preview.jsonc` 缺失 `COMMERCE_API` 绑定导致预览交易全 503。<br>**修复**：始终先剥离受信任内部头；对资产 503 返回可重试 503；建立公开 `/api/*` 路由白名单；补齐 staging 预览 `COMMERCE_API` 绑定。 |
| **CR-023** | `H-20` | 本地 Bun 验证 + 代码证实 | `packages/contracts/src/storefront-links.ts:19-24`<br>`packages/contracts/src/catalog.ts:104-112,442-464,518`<br>`packages/contracts/src/platform.ts:5-14,491`<br>`packages/contracts/src/checkout.ts:51-58`<br>`packages/contracts/src/admin.ts:955-971`<br>`packages/contracts/src/storefront-experience.ts:764` | **契约层允许 `/\evil.com` 开放重定向与 `javascript:` / `data:` 危险 URL。** 相对路径正则仅挡 `//` 不挡 `/\`（WHATWG URL 解析为外域）；裸 `z.url()` 在 Zod v4 放行 `javascript:alert(1)`；预览授权 `origin` 未要求 `url.origin === value` 且未禁 userinfo。<br>**修复**：相对路径统一禁止 `\`、`..` 与控制字符；所有外链与 Origin 统一使用无凭证 HTTPS Schema。 |
| **CR-024** | `H-24` | 本地 Bun 验证 + 代码证实 | `packages/contracts/src/storefront-experience.ts:1049-1062` | **`validateThemePackage` 远程媒体域名白名单仅检查首个设置项且漏检 `shellSettings`。** `.find()` 匹配首个合法远端资源后即停止，同组件后续远端资源与全部 `shellSettings` 绕过白名单。<br>**修复**：遍历所有 `section`、`block` 与 `shellSettings` 中的每一个远端 `asset` 默认值。 |
| **CR-025** | `H-26` | 代码证实 | `tools/verify-github-oidc-claims.ts:73-99`<br>`.github/workflows/deploy.yml:226-236`<br>`.github/workflows/prepare-fashion-staging-u12.yml:204-243`<br>`.github/workflows/prepare-staging-catalog-successor.yml:54-69` | **OIDC JWT 未验证加密签名；且 3 个工作流明文上传完整 D1 SQL 备份至 GitHub Artifacts。** OIDC 脚本仅 Base64 解码 Payload 可被无签名 Token 伪造；未加密 `.sql` 导出含管理员密码哈希、会话元数据与订单 PII，在 Artifact 留存 7–14 天。<br>**修复**：用 GitHub 官方 JWKS 校验 RS256 签名；D1 备份改存私有 R2 或加密后再上传。 |
| **CR-026** | `H-28` | 代码证实 | `apps/admin/src/services/iam/api.ts:38-85`<br>`apps/admin/src/services/storefront/api.ts:183-622`<br>`apps/admin/src/services/catalog/api.ts:48-485`<br>`apps/admin/src/pages/storefront/theme-editor/preview-pane.tsx:114` | **Admin 客户端多处 API 路径未用 `encodeURIComponent`，存在客户端路径穿越。** `useParams()` 自动解码 `%2F`/`..%2F`，直接插值可让特制链接发起跨路径已认证请求。<br>**修复**：全部路径参数包裹 `encodeURIComponent(...)`，多段媒体键分段校验与编码。 |
| **CR-027** | `H-29` | 代码证实 | `apps/admin/worker/index.ts:21-44`<br>`apps/admin/public/_headers:1-12` | **Admin Worker 注入 nonce 后未删过期 `Content-Length`/`ETag`、全量透传头至 `/admin/session`，且主管理台缺 CSP。** 注入 4 处 nonce 后正文增 176 字节，残留旧 `Content-Length` 会截断 HTML 末尾；转发条件头可致 `/admin/session` 返 304 误拒；主 SPA `/*` 无 CSP。<br>**修复**：改写 HTML 时删除 `Content-Length`/`ETag`；仅白名单透传 `cookie`/`origin`/`sec-fetch-site`；补充主管理台 CSP。 |
| **CR-028** | `R11` | 代码证实 | `apps/admin/src/infrastructure/auth/auth-context.tsx:112`<br>`apps/api/src/iam/password-auth.ts:509` | **Admin 登出失败时仍清空本地状态跳登录页，服务端会话未撤销。** 网络中断或服务端失败导致撤销未生效，恢复联网刷新后原账号会话自动恢复。<br>**修复**：登出失败时保留未确认提示与重试入口，确认服务端撤销或会话已失效后再退出登录态。 |

### C. 队列、发布、数据库、Storefront 与 Admin 核心功能（17 项）

| 编号 | 来源 | 证据 | 位置 | 问题描述、影响与修复方向 |
| :--- | :--- | :--- | :--- | :--- |
| **CR-029** | `R12` + `H-8` | 代码证实 | `apps/api/src/reporting/public-products.ts:16-42`<br>`apps/api/src/publishing/storefront-publications.ts:794-797`<br>`apps/api/src/analytics/service.ts:13,26` | **v3 正式发布目录被 `getPublicRelease` 拒绝，致全站流量 403 与报表商品链接失效。** v3 发布激活 `purpose = 'private-preview'` 目录仅改 `status = 'deployed'`，但 `getPublicRelease` 强要求 SQL 与 manifest 均为 `public`。<br>**修复**：对齐 `catalog-resources.ts`，按当前环境已激活的 `storefront_publications` 解析公开统计目录。 |
| **CR-030** | `R18` + `H-9` | 代码证实 | `apps/api/src/automation/queue-consumer.ts:19-41` | **`dispatchPendingNotifications` 在 99–100 条任务时超 D1 100 参数上限陷入无限重发。** `LIMIT 100` 入队后 `UPDATE ... WHERE id IN (...)` 绑定 101–102 个参数失败，`enqueued_at` 永不更新，每 5 分钟重复派发且饿死后续任务。<br>**修复**：改用 `WHERE id IN (SELECT value FROM json_each(?))` 或降低批量上限至 ≤90。 |
| **CR-031** | `H-10` | 代码证实 | `apps/api/src/automation/workflows.ts:384-404`<br>`apps/api/src/automation/queue-consumer.ts:21-28,66-83`<br>`apps/api/src/automation/deduplication.ts:75-83` | **通知队列/Workflow 存在 `processing` 永久孤儿任务、批次中断与重放 ID 截断碰撞。** 10s 重试撞上 2 分钟有效租约被误判 `duplicate` 提前结束 Workflow 且不再回收过期 `processing`；`catch` 中裸调 `.get()` 可中断整批；`.slice(0, 100)` 会截断长 `jobId` 的 `-replay-N`。<br>**修复**：派发查询纳入过期 `processing` 回收；用 `jobId` 短哈希拼 `-replay-${replayCount}`；每条消息独立容错。 |
| **CR-032** | `R40` | 本地运行已证实 | `apps/storefront/app/theme-engine/renderer.vue:82`<br>`apps/storefront/scripts/static-page-verification.ts:16`<br>`.github/workflows/preview-storefront.yml:473` | **合法自定义主题色输出内联 `style`，导致正式预览构建校验必败。** 仅配置合法 `#123456` 强调色即输出内联样式，被静态 HTML 校验器拒绝。<br>**修复**：将实例主题样式生成至随预览工件交付的独立 CSS 文件，并补充改色后的构建校验用例。 |
| **CR-033** | `R42` | 本地双仓夹具实测 | `tools/import-admin-template.ts:246,286` | **Admin 模板重新导入递归删除整个 `apps/admin` 且无回滚。** 实测确认同名未提交改动被覆盖、本地新增已跟踪与未跟踪文件被直接删除，写清单失败也无法恢复。<br>**修复**：首次导入限定空目录，已有目录改为基于清单做差异更新并保护本地文件与失败回滚。 |
| **CR-034** | `R57` + `H-13` | 代码证实 | `apps/storefront/worker/preview-access.ts:369,701-710`<br>`apps/storefront/scripts/resolve-prerender-routes.ts:6` | **私有预览 `/orders/:token` 恒返 404。** `previewPlatformRoutes` 漏 `/orders/access`，且 `preview-access.ts` 未用 `orderAccessAssetPath` 重写订单路径。<br>**修复**：补充 `"/orders/access"` 静态壳并在 `preview-access.ts` 应用 `orderAccessAssetPath()`。 |
| **CR-035** | `H-14` | 代码证实 | `apps/storefront/app/pages/orders/[token].vue:81-86` | **`onMounted` 内创建 `watch` 致组件卸载后永久泄漏。** 离开订单页后单例 `useRoute()` 变更仍持续触发 `loadOrder(true)` 发起 `GET /api/orders/`。<br>**修复**：在 `onBeforeUnmount` 停止 watcher 或将 `watch` 移至 `<script setup>` 顶层。 |
| **CR-036** | `R27` + `H-16` | 代码证实 | `apps/storefront/app/plugins/traffic.client.ts:13-25`<br>`apps/storefront/app/StorefrontExperience.vue:366-389` | **主题模式店面静默丢弃 100% 商品页流量与 SPA 跳转统计。** `<ThemeRenderer>` 跳过 `<NuxtPage>`，导致 `payload.data["catalog-product:${slug}"]` 恒为空且 `page:finish` 不触发。<br>**修复**：从 `activeExperienceProviderInput.release` 解析商品 ID，并改用 `nuxtApp.$router.afterEach`。 |
| **CR-037** | `R45` + `H-17` | 代码证实 | `apps/storefront/app/themes/fashion-store/components/redesign/HomeProductsV2.vue:44-69`<br>`apps/storefront/app/themes/fashion-store/components/redesign/StorefrontCollectionPageV2.vue:194-219`<br>`apps/storefront/app/themes/fashion-store/composables/useFashionStoreProductActionPort.ts:105` | **V2 首页/集合页一键加购跳过实时校验、静默吞错并可能写入假预览车。** 缺货或网络异常时无任何提示，且绕过 `verifyProductCartAdd()`。<br>**修复**：统一走 `verifyProductCartAdd()`、将错误回传并渲染 `role="alert"`、仅在 `!liveMode` 使用 `previewCart`。 |
| **CR-038** | `R37` + `H-18` | 本地 Chromium 1440px 实测 + 代码证实 | `apps/storefront/app/themes/fashion-store/components/redesign/ProductGalleryV2.vue:28-44,110-115` | **单图商品桌面端主图塌陷为 76px 细条且违反 ARIA `role="list"` 规范。** 单图时省略缩略图列但仍保留 `76px minmax(0, 1fr)` 两列网格；多图 `role="list"` 下直挂 `<button>` 缺 `listitem`。<br>**修复**：单图切换单列网格；缩略图改用 `<ul><li><button>` 或 `role="group"`。 |
| **CR-039** | `H-19` | 代码证实 | `apps/storefront/app/themes/fashion-store/package-registry.ts:7-64`<br>`registry.ts:3-5` · `resources.ts:5-128` · `redesign-registry.ts:4-10` · `FashionStoreHomeShell.vue:24` | **Storefront 生产包体积严重膨胀。** 历史 JSON + 6 套编辑态包顶层 Zod 解析阻止 Tree-shaking；849KB Crafto 上游 CSS 无条件加载；~150 张演示图静态导入；7 个 V2 页面同步导入破坏路由分包；无条件 preload 装饰首图。<br>**修复**：拆分纯运行时读取器、V2 改用 `defineAsyncComponent`、分离 fixture/演示素材与生产包、按实际首图条件 preload。 |
| **CR-040** | `H-21` | 本地 SQLite 验证 + 代码证实 | `packages/db/migrations/0037_navigation_product_references.sql:18-42` | **商品任意编辑一次后导航反链归档保护触发器即失效。** `products` 原地递增 `version`，但两个触发器按 `product_version = OLD.version` 匹配，编辑后即可归档正被导航引用的商品。<br>**修复**：新增迁移将触发器改为按 `product_id` 匹配。 |
| **CR-041** | `H-22` | 代码证实 | `packages/db/migrations/0035_*.sql` (×3), `0039_*.sql` (×2)<br>`packages/db/migrations/meta/_journal.json:1`<br>`packages/db/vitest.config.ts:5` | **重复迁移编号致测试执行顺序非确定，且 Drizzle `_journal.json` 为空。** `readD1Migrations` 无文件名二次排序，Linux CI 下 `0035_*`/`0039_*` 顺序随机；运行 `drizzle-kit generate` 会从 `0000` 冲突。<br>**修复**：`vitest.config.ts` 按 `(number, name)` 排序，CI 禁止新增重复编号，清理或明确禁用冲突的 `drizzle.config.ts`。 |
| **CR-042** | `R33` + `H-23` | 本地 `packages/db` 测试复现 + 代码证实 | `packages/db/migrations/0039_storefront_publications.sql:1-6`<br>`packages/contracts/src/admin.ts:276-310`<br>`packages/db/test/migrations.test.ts:1224-1230` | **`themes.publish` 权限排序与描述在迁移与契约目录漂移。** 迁移排在 `themes.preview` 后且写 `"versions"`，契约排在其前且写 `"snapshots"`，直接导致 `migrations.test.ts` 失败。<br>**修复**：确定权威定义并通过增量迁移统一新旧库与契约。 |
| **CR-043** | `H-25` | `EXPLAIN QUERY PLAN` 实测 + 代码证实 | `packages/db/migrations/0034_catalog_release_v3_candidates.sql:80-870`<br>`packages/db/migrations/0035_catalog_candidate_shipping_freeze.sql:1-108` | **5 张 v3 源表缺候选写冻结触发器，且 75 个冻结触发器每次写 25 张核心表均全表扫描 `catalog_releases`。** 缺失 `collection_route_redirects`、`content_route_redirects`、`navigation_product_references`、`store_identity_media`、`theme_media` 的冻结保护；`catalog_releases` 缺部分索引致每次写操作扫全表多 MB `manifest_json`。<br>**修复**：建立部分索引 `catalog_releases_pending_candidate_idx` 并补齐 5 张表冻结触发器。 |
| **CR-044** | `H-30` | 代码证实 | `apps/admin/src/infrastructure/http/api-client.ts:164-179`<br>`apps/admin/src/shared/layout/app-shell.tsx:461-466,510-519` | **Admin `normalizeApiError` 覆盖后端 404/5xx 精细错误码；Shell 关键入口键盘不可达。** (1) 404/5xx 分支先于 `parseApiErrorCode`，使 `collection_not_found`、`storefront_editor_session_unavailable`、`admin_auth_not_configured` 永远不可达，且吞掉 `ERR_CANCELED`；(2) 账号菜单与侧边栏折叠为无 `tabIndex`/键盘事件的 `<div>`，键盘用户无法登出或改密。<br>**修复**：优先解析后端 `errorCode` 并透传取消异常；两处控件改为语义 `<button type="button">` 并补 ARIA。 |
| **CR-045** | `R23` + `H-30` | 代码证实 | `apps/admin/src/routes/auth-route-guards.tsx:39-58`<br>`apps/admin/src/pages/auth/login-page.tsx:14-31` | **Admin 登录后丢弃深链 `location.state.from`。** `RequireAuth` 已安全保存原路径，但 `RedirectIfAuthenticated` 硬跳 `/`，未登录直达订单/编辑器详情在登录后被强跳首页。<br>**修复**：在 `RedirectIfAuthenticated` 校验并跳转 `location.state.from`。 |

---

## 四、P2 中危问题（50 项 — 按模块分组）

### 1. API 并发、安全、隐私、队列与配置（19 项）

- **CR-046** `[M-1]` **取消订单与履约推进 TOCTOU 竞态**（`apps/api/src/orders/cancel.ts:50-174`）：先调 Stripe 退款再插 `canceled` 事件，并发进入 `picking` 会导致已退款但取消失败。
- **CR-047** `[R14]` **加购 UPSERT 覆盖而非累加数量**（`apps/api/src/cart/service.ts:531`）：同 SKU 已有 3 件再加 1 件被覆盖为 1，与预览购物车语义冲突。
- **CR-048** `[M-9]` **多仓可用库存口径不一致（购物车 `SUM` vs 预占单仓）及购物车写缺 `status = 'active'` 守卫**（`apps/api/src/cart/service.ts:206-256,515-575`、`reservations.ts:55-63`）。
- **CR-049** `[R36]` **100 国配送区冲突检查超 D1 100 参数上限**（`apps/api/src/shipping/settings.ts:101`）：`zoneId + 100 countries = 101` 参数，应改 `json_each` 或分批。
- **CR-050** `[R52]` **配送区保存缺乐观锁导致并发覆盖运费**（本地 DB 实测，`apps/admin/src/pages/settings/shipping-settings-page.tsx:286`、`apps/api/src/shipping/settings.ts:159-171`）。
- **CR-051** `[R53]` **经营设置保存缺版本锁导致后保存撤销他人改动**（本地 DB 实测，`apps/admin/src/pages/settings/launch-settings-page.tsx:225`、`apps/api/src/settings/launch-configuration.ts:280`）。
- **CR-052** `[M-2]` **管理员登录限流误伤共享 NAT（26 次成功登录触发 429）且缺全局按账号防爆破**（`apps/api/src/iam/password-auth.ts:131-189,267-340`）。
- **CR-053** `[M-3]` **受保护管理员密码重置返回 403 可枚举超管邮箱；`confirmPasswordReset` 缺原子启用/过期/非保护复检**（`apps/api/src/iam/password-auth.ts:240-256,510-541,610-650`）。
- **CR-054** `[M-10]` **最后受保护管理员防误删计数包含已过期管理员**（`apps/api/src/iam/admin-users.ts:179-185`）。
- **CR-055** `[M-4]` **6 个管理端写路由 `idempotency()` 早于 `requirePermission()`**（`apps/api/src/http/app.ts:1731,1833,2998,3199,3220,3255`），允许低权抢占幂等键并缓存 403。
- **CR-056** `[M-5]` **Chunked 请求体全量缓冲进内存 OOM（公共提交/分析/幂等/Webhook）+ 未认证 Stripe Webhook 写放大 D1 `audit_events`**（`public-submission.ts:19-51`、`public-analytics.ts:18-24`、`webhook.ts:11-36`）。
- **CR-057** `[M-6]` **隐私服务导出遗漏未付 `checkout_attempts` PII、泄露员工 `requested_by`/`actor_id`/内部备注、删除未擦除非财务 PII 且无 R2 过期清理**（`apps/api/src/privacy/service.ts:48-130`、`index.ts:19-37`）。
- **CR-058** `[M-7]` **Cron `scheduled()` 5 项维护任务串行无 `try/catch` 隔离**（`apps/api/src/index.ts:28-36`），预览清理异常会阻断库存释放与通知派发。
- **CR-059** `[M-8]` **根请求日志中间件 `catch` 在 Hono v4 永不触发，丢失所有 500 错误详情**（`apps/api/src/http/app.ts:691-705`）。
- **CR-060** `[M-11]` **CSV 报表导出公式注入绕过（前导 `\t`/`\r`/`\n`/空格）与 5 万行双倍编码 OOM**（`apps/api/src/reporting/export.ts:33-37,94-101,158-179`）。
- **CR-061** `[R19 + M-12]` **两处额外 D1 100 参数崩溃 + O(N×M) CPU 风险**：`listReportOrders` 跨窗退款 >98 条崩溃且 `.some()` 嵌套遍历（`reporting/order-metrics.ts:292-311`）；`listContent` `pageSize=100` 绑定 101 参数崩溃（`content/resources.ts:154-170`）。
- **CR-062** `[M-13 + M-14]` **`catalogMediaOrigins` 放行 `//evil.example` 与带凭证 URL 且漏 v3 身份媒体**（`media-origins.ts:20-45`）；**`D1BackupWorkflow` `objectKey` 跨 UTC 午夜漂移**（`d1-backup.ts:155-194`）；**`planCandidateMedia` 全量目录媒体进内存易 OOM**（`candidate-releases.ts:480-555`）；**`publishProduct` 先公开商品再调外部构建钩子缺崩溃恢复**（`releases.ts:242-326`）。
- **CR-063** `[M-15 + M-16 + M-17]` **多处查询缺 `environment` 过滤且 `/health` 一次历史失败永久降级**（`preview.ts:65-75`、`health.ts:10-16`、`content/resources.ts:95-110,255`、`policies.ts:70-112`、`navigation.ts:173-180`）；**内容/政策 Slug 唯一性 TOCTOU 竞态**（`content/resources.ts:234-430`、`policies.ts:209-250`）；**旧迁移 `dry_run` 缓存永久阻塞修复 Contact 后的 v3 升级**（`storefront-experience/service.ts:2383-2437`）；**`POST /admin/operations/jobs/:id/replay` 用模糊 `query` 回查可能返回错行**（`app.ts:3510-3519`）；**`POST /drafts/:id/preview` 校验 `operatorRun` 前已写孤儿快照**（`app.ts:2167-2189`）；**`apps/api/wrangler.jsonc` 顶层 `PREVIEW_ARTIFACTS` 指向 development 桶且 production 仍为 `.invalid` 占位/缺 `send_email`**（`wrangler.jsonc:62-66,340-360`）。
- **CR-064** `[R20 + R43 + M-16]` **Fashion staging 重置工具链多处阻断与隐患**：`DISPOSABLE_TABLES` 缺 `store_identity_media` 和 `theme_media`（`fashion-staging-catalog.ts:48-115`）；默认输入摘要与服务端批准值/测试冻结值三方漂移（`run-fashion-staging-catalog-reset.ts:160`、`fashion-staging-catalog.ts:615`）；R2 `delete` 未按 1000 键分批且重置锁无 TTL（`fashion-staging-catalog.ts:448-484,1459-1474`）。

### 2. Packages / Contracts / DB（5 项）

- **CR-065** `[M-18]` **文章 Markdown 40 块上限与嵌套深度可在列表项内无限绕过**（本地验证，`packages/contracts/src/article-markdown.ts:117-146`）。
- **CR-066** `[M-19]` **软删除的体验草稿仍可通过数据库触发器被发布、迁移、编辑或创建编辑器会话**（本地 SQLite 验证，`0039_storefront_publications.sql:60-85`、`0040_storefront_editor_lifecycle.sql:1-43`）。
- **CR-067** `[M-20]` **领域与仓库逻辑缺陷**：`calculatePricing` 允许负折扣/运费/税/单价（`pricing.ts:32-58`）；`reserveInventoryGroup` 按字符串而非时间戳比较 ISO 日期（`repositories/inventory.ts:89-92`）；`findUpgradeConflicts` 漏检致死冲突（`domain/storefront-experience.ts:395-454`）；`createTemplateOverride` 跨区移动 Block 生成冲突操作序（`domain/storefront-experience.ts:320-393`）。
- **CR-068** `[M-21]` **Drizzle `schema/index.ts` 与 SQL 迁移严重漂移（漏 11 张表、`invited_by_id` 可空性冲突、漏 `removed_at` 及 15+ 索引），且热表缺少关键外键索引**（`order_lines(order_id)`、`product_media(product_id, position)`、`notification_jobs(order_id)`、`checkout_attempts(cart_id)`、`orders(provider_payment_id)`/`(email)`、`shipping_zone_countries(country_code)`、`audit_events(created_at)`、`prices(variant_id)`）。
- **CR-069** `[M-22]` **SQLite `NULL != 3` 致旧 v1 发布绕过不可变触发器**（`0039_storefront_publications.sql:124-130`）；**`reportingQuerySchema` 放行 `"9999-99-99"` 与无效时区**（`reporting.ts:6-15`）；**`canonicalStorefrontJson` 遇 `undefined` 产出非法 JSON 且键排序依赖宿主 locale**（`storefront-publication.ts:212-220`、`catalog.ts:1007-1015`）；**`recordProviderEvent` 用 `INSERT OR IGNORE` 掩盖 FK/CHECK 失败**（`payment-events.ts:21-60`）。

### 3. Storefront 与主题 V2（12 项）

- **CR-070** `[R29 + M-23]` **`canonicalUrl` 拼接绝对 R2/CDN 图片 URL 产出畸形 `Product.image` 与 `og:image`**（本地验证，`apps/storefront/app/utils/seo.ts:31-53`、`pages/products/[slug].vue:67`）。
- **CR-071** `[R61 + M-24]` **静态预渲染页使用 `?legacy=1` / `?hero=full-bleed` 触发整树水合不匹配且 `body` 残留 V2 样式标识**（本地 Chromium 9 路径实测，`StorefrontExperience.vue:55-57,327-340`、`HomeHeroV2.vue:16-25`、`critical.css:77`）。
- **CR-072** `[M-25]` **未 `try/catch` 的 `sessionStorage` / `localStorage` 在隐私模式下中断 Stripe 跳转或卡死支付结果页**（`features/checkout/session.ts:31-57`、`features/cart/use-guest-cart.ts:83-135`）。
- **CR-073** `[M-26]` **安全头、SEO 与无障碍地标漂移**：`preview-access.ts` 交易响应缺安全头且 `/__preview/context` 允许非 GET/HEAD；`public/_headers` 缺 `/account`、`/wishlist`、`/cart/` 的 `noindex` 与公开 CSP；平台页使用静态占位 origin 且与 `StorefrontExperience.vue` 头冲突；默认布局下 `/orders/:token` 与 `/checkout/complete` 嵌套双 `<main>`。
- **CR-074** `[R15]` **装修编辑器与顾客端 V2 注册表不一致**（`editor/app/pages/index.vue:295`、`redesign-registry.ts:17`）：编辑器可见并保存发布的公告/走马灯在默认公开 V2 被 `HomeEmptySectionV2` 替换不展示。
- **CR-075** `[R16 + R56]` **未配置政策与错误默认商号硬编码**：缺已发布政策时 V2 商品页与 FAQ 仍硬写 30 天退货与国际配送（`StorefrontProductPageV2.vue:210`）；live 关于页空态回退展示另一家商号 `"Northline Apparel Studio"`（本地构建实测，`FashionStoreContentState.vue:50`）。
- **CR-076** `[R17 + R38 + M-28]` **V2 购物袋/购物车多重缺陷**：`StorefrontCartPageV2` 缺加载/错误态且忽略服务端行级调整继续放行进入结账（`StorefrontCartPageV2.vue:42,160-290`）；与 `StorefrontBagDrawer` 硬编码虚假 `$150` 包邮门槛（`StorefrontBagDrawer.vue:23-24,211-223`）。
- **CR-077** `[R41 + M-28]` **V2 商品页边界缺陷**：评价重试改内容复用旧幂等键致 409 死锁（`StorefrontProductPageV2.vue:385`）；`repeat(review.rating)` RangeError 风险；跨选项可用性错误与无匹配变体仍可点加购；相关商品加购吞错；分享定时器卸载未清理（`StorefrontProductPageV2.vue:173-363,630`）。
- **CR-078** `[R46]` **V2 集合页库存查询失败后列表回退全部商品但仍显示已选筛选条件与误导总数**（`StorefrontCollectionPageV2.vue:129,157`）。
- **CR-079** `[M-28]` **V2 与旧组件多处无障碍与内容渲染缺陷**：`HomeHeroV2` `tablist` 缺 `role="tab"`、`FashionStoreCheckoutPage` 嵌套交互式 `checkbox`、`StorefrontBagDrawer` 与 `StorefrontCollectionPageV2` 抽屉缺焦点陷阱/恢复与 Esc 监听；`FashionStoreLiveContactPage.vue:124-149` 静默丢弃 `markdown` 内容区块。
- **CR-080** `[R58 + R59]` **私有预览交互断层**：预览商品页显示评价表单但预览代理不支持提交评价（`StorefrontProductPageV2.vue:677`、`preview-access.ts:384`）；Stripe 跨站回跳至私有预览主机时因 `__Host-shoppp-preview` 为 `SameSite=Strict`，首次导航不带 Cookie 被拒（`preview-access.ts:622,658`、`apps/api/wrangler.jsonc:148`）。
- **CR-081** `[R60]` **已发布 CMS 页面与文章未写入站点地图**（本地生成实测，`apps/storefront/scripts/prepare-release.ts:244`、`apps/storefront/app/theme-engine/routes.ts:72`）。

### 4. Admin 前端（8 项）

- **CR-082** `[M-29]` **`apps/admin/public/_headers` 缓存规则 `/assets/*` 与 Rsbuild 实际输出 `/static/*` 不匹配**（`public/_headers:1-12`、`rsbuild.config.ts:68-73`），导致所有内容哈希 JS/CSS 每次按 `no-store` 重新下载。
- **CR-083** `[R25 + M-30]` **`ForbiddenPage` 引导按钮固定跳 `/catalog/products`**（`forbidden-page.tsx:18-20`），无 `catalog.read` 权限的员工陷入 403 死循环。
- **CR-084** `[R22 + M-30]` **原始 `File` 上传未豁免 Axios 30s 超时**（`api-client.ts:198-211`、`catalog/api.ts:468`、`store-identity-media.ts:25`），慢网上传合法大图（≤10 MiB）30s 中断。
- **CR-085** `[R21]` **员工邀请与改角色仅拉取第一页 100 条角色**（`user-detail-page.tsx:101`、`users-page.tsx:77`），第 101 条及以后合法角色不可选。
- **CR-086** `[R24 + R26 + R54]` **前端写操作重试未复用幂等键导致重复创建或冲突**：新建设计草稿（`themes-page.tsx:370`、`storefront/api.ts:433`）、复制草稿（`storefront/api.ts:445`）、保存配送区（`shipping/api.ts:18`）。
- **CR-087** `[R55]` **已归档商品在商品列表仍展示可点击的“发布”按钮**（`catalog-list-page.tsx:311`、`releases.ts:214`），提交必返 409。
- **CR-088** `[M-30]` **Admin i18n、表单校验与浏览器兼容缺陷**：认证/列表刷新/缺省用户名/报表列设置绕过 i18n（中英混出）；Contact 服务时间 `Form.List` `dependencies` 路径错误导致联动校验失效（`contact-settings-page.tsx:357-396`）；`zh-CN` 编辑系统角色会把中文译名写脏后端（`role-detail-page.tsx:284-302`）；`saveBlob` 同步 `revokeObjectURL` 破坏 Safari 下载（`download.ts:57-65`）。
- **CR-089** `[M-30]` **Admin 异步卸载守卫、防白屏与性能缺陷**：`useLatestRequest` / `useTemplateListController` / `VersionHistory`（含回滚双击缺 `useRef` 锁及 1–2 字原因绕过）/ `NavigationPage` / `ThemeUpgrade` 等缺卸载守卫；商品表单裸 `JSON.parse` 与 `Invalid Date` 无错误边界可白屏（`product-draft-fields.tsx:53-77,242`、`published-revision-values.ts:11-34`）；`CollectionFormPage` 每次增删改序重拉 100 条商品（`collection-form-page.tsx:142-169`）。

### 5. 工具链、测试门禁与仓库治理（6 项）

- **CR-090** `[R31 + M-31]` **`verify-theme-change-impact.ts` 遗漏 `StorefrontExperience.vue`、`theme-engine/`、`features/`、`packages/contracts/` 且 `git diff` 排除删除文件**（本地实测，`tools/verify-theme-change-impact.ts:12-18,158`），改动核心渲染引擎静默跳过主题测试。
- **CR-091** `[R05]` **履约验收 E2E 仍按旧按钮名 `"Mark picking"` 与旧最小货币单位 `1` 断言**（`e2e/admin-fulfillment.spec.ts:30`、`apps/admin/src/pages/orders/order-detail.tsx:38,274`），正常页面必败且金额语义翻百倍。
- **CR-092** `[R32 + R34 + R39]` **既有测试套件 3 项确定性门禁故障（均已本地复现）**：`admin-route-permission-matrix.test.ts:19` 正则只认双引号误报单引号路由；`fashion-store-theme.test.ts:417` 写死 3 个 `@font-face` 与现有 `3+1 local()` 冲突；`import-admin-template.test.ts:71` 假定 Git 默认分支为 `master` 在 `main` 环境必败。
- **CR-093** `[R44 + R47 + R48]` **工具与无障碍门禁缺口**：`capture-theme-named-states.ts:993,1290` 拼错过滤参数时跳过全部用例仍写成功报告并覆盖旧报告；`dev-fashion-store.ts:64` 指定 `--source=local` 仍继承远端目录 URL 优先读远端；`apps/storefront/e2e/a11y.spec.ts:56` 把 12 组色彩豁免选择器从**整个**无障碍扫描中排除，漏检页脚与输入框结构问题。
- **CR-094** `[M-31]` **D1 管理脚本非临时守卫表残留与 CLI 传哈希、`jsonc.ts` 正则破坏字符串**：4 个脚本（`provision-fashion-staging-u12-preparer.ts`、`bootstrap-admin.ts`、`recover-admin-password.ts`、`provision-admin-service.ts`）失败后残留非 `TEMP` 守卫表阻塞重试（其中 U12 脚本先写后检，密码/服务脚本通过 argv 暴露哈希）；`tools/lib/jsonc.ts:49` 全局正则破坏字符串内 `,}` / `,]`。
- **CR-095** `[M-31]` **89 MB 第三方 `templates/Crafto...`（含 25 个 `.php` 与 macOS `._*` 垃圾文件）直接入库并被 `check-boundaries.ts` 全量扫描**（`tools/check-boundaries.ts:6-17`）。

---

## 五、P3 低危与治理建议（9 项）

- **CR-096** `[R50 + L-2]` `payments/session.ts:179,229` 先锁定库存再校验令牌有效期与支付回跳 URL，配置异常会遗留 `active` 预留与 `validating` 结账记录（Codex 本地实测）；同时 `stripe-adapter.ts:239` 外呼缺 `AbortSignal.timeout`。
- **CR-097** `[L-1]` 静态服务密钥比较未使用常量时间（`app.ts:629,647,670`、`storefront-experience/preview.ts:111`）。
- **CR-098** `[L-3]` `security/redaction.ts:64-68` 仅脱敏单段 `/orders/:token/?$`，多段路径 `/orders/:token/extra` 会泄露原始访客 Token 到日志与 Analytics Engine。
- **CR-099** `[L-4]` API/DB 若干小边界：`media/library.ts:36,95` LIKE 未先转义 `\` 且分页总数偏差；`createProduct` 对 `scheduled` 仍返回 `status: "draft"`；多处审计硬编码 `actor_type = 'admin'`；`fashion-staging-operator.ts` 未限制 `workflowRunAttempt >= 1`；`publishing/releases.ts:429` 在触发构建钩子后才检查 `started.meta.changes`；`reporting/export.ts:288` 跨环境 403 早于 404。
- **CR-100** `[L-4]` 契约/领域/DB 小缺口：`navigationMenuWriteRequestSchema` `.slice(1)` 裁掉 `"items"` 路径；`carts` `ON DELETE SET NULL` 与预占不可变触发器冲突；`quoteShippingMethods` 未归一化币种且允许负免邮门槛；部分列表 `page` 缺 `.max()` 上限；角色权限数组未去重；取消库存流水触发器未限 `quantity_delta > 0`。
- **CR-101** `[L-5]` Storefront 小边界：`preview-access.ts:117-121` 将含 `.` 的商品 slug 误判为文件扩展名 404；`editor/app/pages/index.vue:234,259` 心跳缺 `encodeURIComponent` 与 `new URL` 保护；`checkout/complete.vue:109` 非 live 模式不刷新购物车；`FashionStoreFooter` 非 legacy 固定展示 `"My account"`；`FashionStoreProductLightbox` `height === 0` 除零；多处 `[0]!` 非空断言与首页双 `<h1>`。
- **CR-102** `[L-5]` Admin 小问题与代码治理：`NotFoundPage` 未挂载；`msw` 放在 `dependencies` 而非 `devDependencies`；`AppShell` 重复点击当前偏好滞留 toast；多个页面参数校验/凭证/重排竞态细节（`policies-page`、`navigation-page`、`order-report-page`、`launch-settings-page`、`shipping-settings-page`、`change-password-modal`、`file-preview`、`published-product-revision-editor`、`preview-pane`、`store-identity-page`）；9 个 700–1212 行超大页面与 5 处未 `useMemo` 的列表 `spec`。
- **CR-103** `[L-5]` CI/测试门禁细节：`prepare-fashion-staging-u12.yml:50` 冗余 `actions: write`；`deploy.yml` `$E2E_PRODUCT_SLUG` 未做正则校验、`approve-human-access` 无审批人时静默回退至触发者；`e2e/accessibility.spec.ts:32` 忽略 Admin `serious` 级违规；`run-workspace-script.ts` 未知 workspace 静默返回 0；`verify-static-output.ts` 密钥扫描覆盖面有限。
- **CR-104** `[工作区脏改动记录]` `apps/admin/rsbuild.config.ts` 未提交变更在生产 `build` 禁用 `sourceMap`（合理的安全/体积改进，待确认后随批次提交）。

---

## 六、本地验证基线（沿用 Codex 实测记录与边界）

| 验证项 | 本地结果与结论 |
| :--- | :--- |
| `apps/admin` `bun run build:test` | 通过（含编辑器构建与 `tsc -b`）。 |
| `apps/admin` 全量单测（关闭 Node WebStorage + 2 Worker） | 987/1,010 通过，23 项达到原 10s 超时（IAM 11、报表 5、内容编辑 4、集合 2、商品表单 1）；其中集合列表组合用例在隔离单 Worker 复核仍 11.3s 超时。**L4 门禁未通过。** |
| `packages/{domain,contracts}` + `db/seed` | 112/112 通过；46 个 SQL 迁移可产出 91 张表。 |
| `packages/db` `test:workers` | 20/22 通过，明确失败对应 `CR-042`（`themes.publish` 契约漂移）。 |
| `apps/api` `test:workers` | 374/432 通过（51 失败、7 跳过）；5 项明确断言失败对应 `CR-064`（重置表清单漏表），其余为首次超时。 |
| `apps/storefront` `bun run test` | 410/414 通过；明确失败对应 `CR-092`（`@font-face` 断言），另有子进程超时。 |
| 根 `tools` + `formal-publication-context.test.ts` | Bun 1.3.5 复核 8 项确定性断言失败（含 `CR-092`、`CR-064` 及开发脚本/工作流/主计划文本断言漂移）。 |
| 静态隔离与类型检查 | `tsc`（tools / e2e）、`verify:environment`、`generate-storefront-theme-catalog --check` 均通过。 |
| **未覆盖边界** | 真实线上部署、受保护 Staging 远程运行、真实 Stripe 扣款/退款与真实管理员登录态均未执行，本报告用于排期修复，不作为上线验收凭证。 |

---

## 七、务实裁决与瘦身执行清单（去过度设计 / 去过度防御）

结合 Shoppp 当前为**单人开发、预上线加固阶段**的真实约束，对全部 104 项做二次务实裁决，按“减法优先、高 ROI 优先”收口执行范围：

### 1. 降级 / 暂不处理（过度防御、威胁模型错配或远期多角色诉求）

| 编号 | 裁决 | 理由 |
| :--- | :--- | :--- |
| `CR-025`（前半：OIDC 本地验签） | **Won't Fix** | 同机 Runner 刚向 GitHub 取回 OIDC Token 又在同机验签无实际加密意义且增外网抖动（后半“明文 SQL 备份”私有单人仓降 P2）。 |
| `CR-003`（`deploy.yml` 死锁） | **P0 → P3** | 经核 `verify-release-staging-latency.test.ts:111`，正式发布路径（`--formal-publication`）不受演练开关限制；旧目录路径锁为刻意预上线护栏。 |
| `CR-006`（Workflow 输入插值） | **P0 → P3** | 仅维护者 `workflow_dispatch` 可触发，属低成本卫生项而非 P0 阻断。 |
| `CR-026`（Admin 客户端路径未编码） | **P1 → P3** | 后端全量 `requirePermission` 鉴权，无越权风险，属编码卫生项。 |
| `CR-023`（内部契约 URL/路径） | **P1 → P2** | 内部/Stripe 产出的 URL 风险极低，仅需在公开外链/路由正则顺手收紧，无需全量按 P1 改造。 |
| `CR-020`（`uploadCatalogMedia` 魔数） | **P1 → P2/P3** | 仅 `catalog.write` 管理员可写且媒体托管在独立 `*.r2.dev` 域，风险可控。 |
| `CR-027`（后半：主 Admin SPA 严格 CSP） | **暂不做** | 仅修 Worker 过期 `Content-Length`；重度依赖 AntD/ECharts/CodeMirror 的内部后台强上严格 CSP 易误伤且收益低。 |
| `CR-019`、`CR-053`、`CR-054`、`CR-055`、`CR-060`、`CR-097` | **降 P2/P3** | 依赖多角色对抗威胁模型，1–3 行顺手可修项（如 `CR-019`）随手修，不做独立高优排期。 |
| `CR-050`、`CR-051`、`CR-085`、`CR-086`、`CR-052`（多层分布式限流）、`CR-056`（全量流式重写） | **Defer** | 属于多人协同大型 SaaS 诉求，待真实多人协作或高流量阶段再补。 |

### 2. 简化修复方案（避免过度设计）

- **`CR-043`**：只给 `catalog_releases` 加 **1 条部分索引**，**不再**给 5 张表追加 15 个 SQLite 触发器。
- **`CR-068`**：已证实 `packages/db/src/schema/index.ts` 在运行时零引用；**不再**同步维护 1,500 行 Drizzle Schema，只补热表关键 SQLite 索引。
- **`CR-066`**：应用层加 `removed_at IS NULL` 检查，不再堆 DB 触发器。
- **`CR-002`**：不新建独立加密重放存储；直接修 `idempotency.ts`（仅缓存 2xx JSON、校验/清理 `expires_at`、不缓存明文 `CartToken`/`orderAccessToken`）。
- **`CR-007` / `CR-008` / `CR-009` / `CR-010`**：仅修 `retrieveRefund` 不误标 `failed`、允许 `order_creation_failed` 重试、处理 `refund.updated`，不新建取消中间态机或工单子系统。
- **`CR-033`**：`import-admin-template.ts` 非空目录默认拒绝 + `--force` 开关，不写清单 Diff/回滚引擎。

### 3. 瘦身后的核心执行清单（按批次推进）

- **Batch A（Worker 路由、CI 与缓存）**：`CR-001`、`CR-027`（仅 `Content-Length`/头白名单）、`CR-082`、`CR-004`、`CR-022`（极简版）、`CR-034`。
- **Batch B（API 幂等、交易/退款/审计、公网防刷与 D1 参数上限）**：`CR-002`（极简版）、`CR-007`、`CR-008`、`CR-009`、`CR-012`、`CR-016`、`CR-017`、`CR-018`、`CR-019`（2 行顺手修）、`CR-029`、`CR-030`、`CR-061`、`CR-058`（Cron 异常隔离）。
- **Batch C（DB 索引、权限漂移与既有测试门禁）**：`CR-042`、`CR-043`（仅索引）、`CR-068`（仅热表索引）、`CR-092`。
- **Batch D（Storefront V2、结账串单、多币种、SEO、预览样式与流量）**：`CR-005`、`CR-013`、`CR-014`、`CR-015`、`CR-021`、`CR-070`、`CR-032`、`CR-035`、`CR-036`、`CR-037`、`CR-038`。
- **Batch E（Admin 登出、错误码、深链与键盘可达）**：`CR-028`、`CR-044`、`CR-045`。

### 4. 执行与验证状态（2026-12-22）

- **已落地并验证**：
  - **Batch A**：`CR-001`、`CR-027`、`CR-082`、`CR-004`、`CR-022`、`CR-034`。
  - **Batch B**：`CR-002`、`CR-007`、`CR-008`、`CR-009`、`CR-012`、`CR-016`、`CR-017`、`CR-018`、`CR-019`、`CR-029`、`CR-030`、`CR-058`、`CR-061`、`CR-096`。
  - **Batch C**：`CR-033`、`CR-041`、`CR-042`、`CR-043`（仅部分索引）、`CR-068`（仅热表索引）、`CR-092`。
  - **Batch D**：`CR-005`（保留 V2 默认开启，补齐 V2 `data-runtime-status`、购物车首载与结账自动运费报价，并更新正式发布与 Fashion U12 两套 E2E 适配 V2）、`CR-013`、`CR-014`、`CR-015`、`CR-021`、`CR-032`、`CR-035`、`CR-036`、`CR-037`、`CR-038`、`CR-070`、`CR-072`。
  - **Batch E**：`CR-028`、`CR-044`、`CR-045`、`CR-083`、`CR-084`。
- **待决策项**：无（`CR-005` 已按“保留 V2 默认开启 + 适配 2 套正式 E2E”落地；`apps/admin/rsbuild.config.ts` 生产关闭 `sourceMap` 改动已确认保留）。
- **验证结果**：全仓 `typecheck`（`NUXT_TELEMETRY_DISABLED=1 CI=1 bun run typecheck`）、`check:boundaries`、`check-admin-i18n.ts`、`packages/db` Worker 测试（22/22）、`apps/api` 定向 Worker 测试（113/113，涵盖结账/订单/退款/权限/内容/通知/隐私/库存/报表/流量）、`tools`+`contracts`+`storefront` 定向测试（226/226）、`apps/admin` 定向测试（76/76）均全部通过；未运行真实浏览器渲染与 Staging/线上部署验收。

---

## 八、完整双向追溯表（0 遗漏核对）

### Codex `R01–R61` → 整合编号映射
- `R01→CR-007` · `R02→CR-009` · `R03→CR-014` · `R04→CR-014` · `R05→CR-091` · `R06→CR-001` · `R07→CR-010` · `R08→CR-011` · `R09→CR-008` · `R10→CR-012`
- `R11→CR-028` · `R12→CR-029` · `R13→CR-014` · `R14→CR-047` · `R15→CR-074` · `R16→CR-075` · `R17→CR-076` · `R18→CR-030` · `R19→CR-061` · `R20→CR-064`
- `R21→CR-085` · `R22→CR-084` · `R23→CR-045` · `R24→CR-086` · `R25→CR-083` · `R26→CR-086` · `R27→CR-036` · `R28→CR-022` · `R29→CR-070` · `R30→CR-005`
- `R31→CR-090` · `R32→CR-092` · `R33→CR-042` · `R34→CR-092` · `R35→CR-013` · `R36→CR-049` · `R37→CR-038` · `R38→CR-076` · `R39→CR-092` · `R40→CR-032`
- `R41→CR-077` · `R42→CR-033` · `R43→CR-064` · `R44→CR-093` · `R45→CR-037` · `R46→CR-078` · `R47→CR-093` · `R48→CR-093` · `R49→CR-002` · `R50→CR-096`
- `R51→CR-015` · `R52→CR-050` · `R53→CR-051` · `R54→CR-086` · `R55→CR-087` · `R56→CR-075` · `R57→CR-034` · `R58→CR-080` · `R59→CR-080` · `R60→CR-081` · `R61→CR-071`

### 独立盲审 `C / H / M / L` → 整合编号映射
- **Critical**: `C-1→CR-002` · `C-2→CR-003` · `C-3→CR-004` · `C-4→CR-005` · `C-5→CR-006`
- **High**: `H-1→CR-018` · `H-2→CR-017` · `H-3→CR-007,CR-008` · `H-4→CR-009,CR-010` · `H-5→CR-016` · `H-6→CR-019` · `H-7→CR-020` · `H-8→CR-029` · `H-9→CR-030` · `H-10→CR-031` · `H-11→CR-021` · `H-12→CR-022` · `H-13→CR-034` · `H-14→CR-035` · `H-15→CR-014` · `H-16→CR-036` · `H-17→CR-037` · `H-18→CR-038` · `H-19→CR-039` · `H-20→CR-023` · `H-21→CR-040` · `H-22→CR-041` · `H-23→CR-042` · `H-24→CR-024` · `H-25→CR-043` · `H-26→CR-025` · `H-27→CR-001` · `H-28→CR-026` · `H-29→CR-027` · `H-30→CR-044,CR-045`
- **Medium**: `M-1→CR-046` · `M-2→CR-052` · `M-3→CR-053` · `M-4→CR-055` · `M-5→CR-056` · `M-6→CR-057` · `M-7→CR-058` · `M-8→CR-059` · `M-9→CR-048` · `M-10→CR-054` · `M-11→CR-060` · `M-12→CR-061` · `M-13→CR-062` · `M-14→CR-062` · `M-15→CR-063` · `M-16→CR-063,CR-064` · `M-17→CR-063` · `M-18→CR-065` · `M-19→CR-066` · `M-20→CR-067` · `M-21→CR-068` · `M-22→CR-069` · `M-23→CR-070` · `M-24→CR-071` · `M-25→CR-072` · `M-26→CR-073` · `M-27→CR-013` · `M-28→CR-076,CR-077,CR-079` · `M-29→CR-082` · `M-30→CR-083,CR-084,CR-088,CR-089` · `M-31→CR-090,CR-094,CR-095`
- **Low**: `L-1→CR-097` · `L-2→CR-096` · `L-3→CR-098` · `L-4→CR-099,CR-100` · `L-5→CR-101,CR-102,CR-103,CR-104`
