# 统一表单规范采用记录

本轮在用户确认的五个在用后台统一表单体验。通用规范由底座持有，各项目继续拥有自己的 API、权限、校验、payload、重置、会话和领域状态机。
实施合同来自 `gmxgy-admin-new :: docs/plans/2026-10-14-0025-refactor-admin-form-unification-plan.md`；本文件记录来源、适配边界和目标侧证据，不替代规则或业务合同。

## 1. 来源与底座基线

- 来源 HEAD：`gmxgy-admin-new@d67699abfa8bef071152853aade4bf505986cb83`。
- 回流前底座 HEAD：`bda1b23555eea52f8b998e1c013ab4e0e4cacda7`。
- 来源通用实现：`src/shared/template-kit/recipes/crud-form-drawer-recipe.tsx`、`specs/crud-form-drawer-spec.ts`、`form/use-template-form-controller.ts`；规范为 `docs/ai/ai-rules.md` 第3.1节和 `drawer-form-layout-rules.md`。
- 来源保存/刷新增强测试和60区域回归报告目前含 working-tree 内容，不冒充已提交来源，也不将来源通过数计入目标侧通过数。
- 当前批准运行时来源：`dee59a3c6f3a4ec999c40e392956bab053a48c8c`；批准门禁见§10–11，各下游独立采用。

## 2. 能力与业务边界

| Capability | Generic contract | Local exclusions | Current evidence |
| --- | --- | --- | --- |
| `form-presentation-contract` | 容器与表单类型分别选型、所有右Drawer720、布局判断、常规footer与结果合同、业务与请求错误分流 | 单页字段尺寸、业务接口/模式/权限、领域安全流程、源项目特定订单/课程布局 | 底座权威规则、布局文档与现行投影已落地；L0 链接/YAML/diff检查及底座最终门禁通过，批准运行时来源见§11 |
| `crud-form-drawer` | 三态字段壳、最新差异关闭策略、同步写锁、上传/附加写保护、实例退出与普通保存结果、每个父内容一次刷新 | dirty/payload基线、业务校验、重置、文案与附加动作由页面提供；凭据结果不用普通成功Modal叠加 | 底座 recipe/spec/barrel 与三态 Drawer＋轻量 Modal 示例落地；本地focused/browser及L4通过，批准不可变运行时来源见§11 |
| `form-controller-lifecycle` | readonly行为阻断、迟到详情隔离、初始化与重置接口兼容 | 不增加通用RBAC，不改变目标页面实际读写权限；业务集合仍由页面持有 | 目标本地 readonly/同步写锁/迟到回填隔离已通过 focused 回归；不计来源通过数 |

所有字段、Form外集合、树、上传元数据、动态数组必须继续进入原完整提交和重置合同。
普通创建/编辑、草稿/送审、审核、密码、开户、退款等入口分别冻结自己的可见/可执行条件、校验范围、请求和结果。
业务有结果未知或再认证时保留原operation identity及恢复方式，不能将普通错误提示的“重试”转成盲目重放。

## 3. 五目标基线与适配边界

以下为U1起始盘点；当前状态以§11及U10最终矩阵为准。这里的HEAD只表示2026-10-14开始实施时的目标版本，初始脚手架来源不是最后采用能力版本。
工作区基线和文件SHA保存在来源项目忽略的任务证据目录。下游实施前重取状态；只处理本次拥有的差量。

| Target | Starting HEAD | Adaptation boundary | Existing work | Adoption |
| --- | --- | --- | --- | --- |
| `gmxgy-admin-new` | `d67699abfa8bef071152853aade4bf505986cb83` | 已有大部分Drawer与选型；对照原60区域及新增规范收口缺口 | 记忆治理、规范及表单回归等既有修改保持，按文件/段落交集处理 | 待本地增量验证 |
| `fzzx-admin` | `887447edc6585a4a6ae4c6f5e5e1f20179dc1ee9` | 普通维护迁Drawer，轻量操作保留Modal；教师双提交、旧系统登录/跳转、排考和批量流程保持 | 既有ERRORS.md不纳入能力提交 | 待底座版本与本地适配 |
| `monitoring-admin-for-tcm-hospitals` | `10ad81a07fe6713ca37e4609d66a48f2f0432214` | 医院/专家已有Drawer先统一交互；开户凭据、密码409及本人会话退出保持 | 账号form及测试已有修改，不作首个试点，不覆盖 | 待底座版本与本地适配 |
| `shoppp/apps/admin` | `13a0beba031c945b702820d39a436c8e03a932ea` | 只改Admin；IAM、轻量Modal及工作空间分别整改，locale/version/idempotency/发布状态保留 | 开始时clean；不接管API、storefront和根产品计划 | 待底座版本与本地适配 |
| `sentry-lite/web` | `c22dd0f7e84ecfb3c3fc553b616912d04d7fc0ed` | 只采用真实消费者所需能力；无业务右Drawer不预装recipe；保留reauth/copy-once/operationId及来源重建 | 开始时clean；历史third_party包冻结 | 待底座版本与本地适配 |

`oooooa/apps/pc`继续为retired-project；用户明确本轮不纳入`training-management-admin`。

## 4. 页面与入口合同

逐文件范围以批准计划的Appendix FZ/MH/SP/SL和gmxgy原60区域报告为基线。每文件可能承载多个业务入口，实际迁移前以当前源码、适配层和现有测试拆开记录：

- 主入口容器与合法旧独立入口；mode、资源键、来源query、base path和returnPath。
- 可见条件、disabled条件、执行键和fallback键；readonly附加动作不等于普通保存。
- 校验字段与完整payload分别核对；外部集合、树、上传状态及元数据列入dirty/reset/busy。
- 写结果、关闭、成功反馈、刷新各有唯一owner；当前页reload与跨标签频道不叠加。
- 课程学员picker只回传草稿；班级学员picker确认执行原添加写请求，不能用“选择器”统一成零写。
- 教师草稿/送审、专家开户、Sentry安全恢复和大型工作空间分别保留原合同。

分类、批次与验证证据互相对应，分类数量等于清单总数；待验证保留，不以试点或来源测试替代目标验收。

## 5. 验证与采用

文档基线按L0检查；共享能力按目标真实consumer闭包选择L3测试；底座批准版本按计划执行L4收口。
目标只有完成自己的适用门禁和来源重建，才能登记verified与实际adopted revision。
若旧采用版本无法证明，记录unknown并对该能力做完整目标比较，不伪造old→new增量采用结论。
本轮记录未授权推送或发布；各仓独立保留diff、测试和提交证据。

## 6. U2 本地实现与定向证据（2026-10-14）

U2 从 `codex/page-template-boundary@999074c7372557141964d2f95b65c63c013d7c76` 的现有 checkout 实施。未创建 worktree、改变分支、安装依赖、暂存/提交或远程发布；原未跟踪目录边界计划保持原字节。

- authoritative `ai-rules.md` 第3.1节、通用 Drawer 布局文档及现行 workflow/checklist/recipe/catalog 投影一致；独立与分步示例保留，baseData 的 `noDrawerEdit` 仅约束独立路由演示 fixture。
- committed donor 的 Drawer/spec/详情 generation 行为本地适配；底座保留 `isFormValidationError`、app-base 导航、独立页保存结果及 BroadcastChannel。readonly 与普通提交同步锁同时进入 controller 和容器。
- WIP 保存/刷新与原生频道测试仅作为行为描述，改写目标 harness/fixture 后独立运行；目标缺失的缓存列表刷新失败提示在原列表 recipe 内最小补齐，保持旧数据并只重读。
- 本地 L3 self-check：14个 focused jsdom suites、99条通过；3个 Chromium Browser Mode suites、6条通过（Drawer真实720/footer/body/退出与嵌套Esc、原生频道、现有非表单详情Drawer720）。changed-file production ESLint 通过；兼容的事件 slot 有一行说明充分的 `react-hooks/refs` 工具误判豁免。
- RED 先于行为实现：readonly 程序化写、同tick双写、迟到详情覆盖新add、基础壳readonly；后续分别证明成功写后的读取错误无恢复提示、退出同步回调误弹放弃确认。最终focused/browser验证的是本地稳定树。
- 示例功能测试采用无 motion 的 jsdom harness，真实动画/portal/CSS只由 Browser Mode证明。空间样本为模板代表性名称、备注/规则说明和数字，不宣称真实业务数据验收。

本节不是 `verified` 或最终批准版本：宿主仍需执行约定的 L4 全量 unit、定向 browser 与 `build:test`（含类型检查），固化不可变 newQuickStartRef 后才进入下游采用；这里没有执行单独 typecheck 或 build，也没有将来源证明计作目标证据。

## 7. U2 宿主 L4 复核（2026-10-14）

宿主已独立复核实际 38 个改动路径与预先保存的基线，原未跟踪计划字节未变。以下证明仅属于底座，五个目标仍待本地采用及业务整改。

- `bun run test --pool.maxWorkers=2`：60 个 jsdom 文件、379 个用例全部通过，无跳过；Rstest 0.11.2 的 worker 参数为 `--pool.maxWorkers`。
- 定向 `bun run test:browser`：Drawer recipe、原生刷新频道、table-query 非表单右 Drawer 三个套件，6 个 Chromium 用例全部通过。
- 10 个改动生产文件 ESLint 通过；`bun run build:test` 通过，包含 `tsc -b`，未另跑重复类型检查。
- 宿主补充复现异步字段校验晚于 Drawer 卸载的场景：修正前触发一次写，增加既有 alive guard 后为零写；完整 Drawer 30 用例通过。关闭前已开始的写仍按原结果/恢复合同处理。
- 构建发现一个测试 matcher 的类型声明不兼容，改为等价的实际按钮 `disabled` 属性断言；保存/刷新链路按其原四个网络场景复核，没有降低断言或修改业务行为。

本轮能力将在上述门禁后以路径限定提交固化；U3 采用该真实 Git commit，U10 将来源/目标版本和各仓实际证据一起登记。没有远程推送或发布，不能据此把五项目状态改为 verified。

## 8. U3 真实消费者反馈回流

fzzx 无学时/达到学习记录上限和 Shoppp 商品结构锁定在编辑模式使用 `isReadonly`，原合同保留禁用保存动作。这些是业务阻断态；基础壳由 `modeView.showActions` 控制显隐，`isReadonly` 禁用 Save/Reset 并硬阻断写。真正 readonly 模式仍隐藏普通提交。宿主已在底座新增该状态的先失败用例，避免后续派生把业务状态误当作模式。

该四文件增量再次完成批准版本门禁：60 文件、380 个 unit 全部通过，无跳过；改动生产文件 ESLint 和 `build:test`（含类型检查）通过。Drawer/频道/示例布局未变，复用第7节同一行为版本的6条浏览器证据。U3最终来源版本采用包含此补充的真实提交。

## 9. 基础独立页生命周期反馈回流

Shoppp 的真实基础页消费者验证发现：写入未结束时页头返回仍可执行，异步字段校验在卸载后完成仍可启动写。基础壳在既有返回入口使用提交同步锁与 `saveLoading`，并在提交及状态清理处检查实例仍然存活；不增加全局导航拦截。

底座新增两项独立用例，分别证明慢写期间返回为零、完成后恢复，以及卸载后晚到校验为零写。初次返回测试误把 SVG 当作 button，已按既有无障碍名称修正选择器；卸载后写入的先失败证据和 Shoppp 的真实消费者证据保留。

宿主最终 L4：60 个 unit 文件、382 个用例全部通过，无跳过；两个改动代码文件 ESLint 和 `build:test`（含类型检查）通过。Drawer、频道和空间布局未变，复用第7节同一行为版本的6条 Browser 证据。该增量作为新的不可变来源版本，下游需独立采用并验证，不能继承底座测试通过数。

## 10. 必要业务确认的中性取消

Shoppp 权限变化确认与 fzzx 教室修改对排考影响确认，都是保存前必须保留的业务分支。用户取消不属于写失败；Drawer 提交结果仅增加 `{ cancelled: true }` 分支，释放既有同步锁、保留输入，且不关闭、成功反馈或刷新。不增加确认配置、策略框架或通用 Modal recipe。

先失败证据为 runner 拒绝两次未处理 TypeError：旧实现直接读取取消结果上不存在的 `error.message`；用例本身的零刷新断言通过，不能记成用例断言失败。修正后 Drawer 完整31项通过；底座最终60文件383项 unit 全部通过，无跳过。三个改动代码文件 ESLint 和 `build:test`（含类型检查）通过。构建中的新增 DOM matcher 类型不兼容已改为等价 `.value` 断言。该分支不改变 CSS、portal 或正常关闭/保存行为，复用既有6条 Browser 证据；实际确认的取消零写由目标消费者独立证明。

## 11. 当前批准来源

最终运行时来源为 `dee59a3c6f3a4ec999c40e392956bab053a48c8c`，包含720 Drawer、只读/阻断状态、有效payload dirty、上传及附加写阻断、退出隔离、唯一结果和刷新、基础页返回/卸载保护、必要业务确认的中性取消。该版本本地60文件383项unit、`build:test` 和改动ESLint通过；未变的空间/portal/频道闭包沿用本轮6项Browser证据。此来源可用于新项目及本次五项目独立适配，目标验收不能继承383条来源测试。

目标当前记录：gmxgy U9（60区域）已完成本轮有界补证；医院监测U4（8领域入口与1示例）已实现并验证，其中账号5文件闭包与用户既有修改共同保留在工作树，未强行纳入提交；Shoppp U8（36消费者）已完成本地采用。fzzx U7已提交19项聚合/工作空间整改，含U6/U5闭包；截至U7的952互异unit按分段通过，构建/lint及各批Browser通过；Sentry已提交13消费者整改，完整候选因既有危险链接文字对比度3.26<4.5仍未通过。精确目标SHA、适用边界和最终门禁由U10总记录登记。历史各节描述其当时阶段，不应据此判断当前来源尚未批准。

## 12. U10 最终收口

当前运行时来源仍为§11的`dee59a3c6f3a4ec999c40e392956bab053a48c8c`。底座及五项目已完成实际简化与代码复核，确认的三项fzzx问题已由先失败测试修复，Shoppp互斥保存补证与医院专家退出后凭据时序也已验证。最终目标源码身份及目标侧门禁见[采用矩阵](downstream-capability-audit.md)。本轮文档收口仅L0；不重跑未变底座，不传播来源测试通过数。Sentry完整候选对比度阻塞、监测账号混合修改和真实环境/人工验收保留，不能把当前工作树全部记为verified。
