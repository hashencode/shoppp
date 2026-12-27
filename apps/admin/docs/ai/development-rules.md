# 开发规则

本文件是本项目唯一的核心开发规范正文，合并原协作约定与实现规则。根 AGENTS 的授权和工作区边界继续生效；原任务权威顺序、专项例外与验收范围不因改名而改变。代码路径均相对仓库根目录，文档任务仍只做范围内的差异、格式和引用检查，不自动触发页面实现、全量测试或构建。

## Execution Principles

通用编码执行原则统一在 Codex 用户级全局 `AGENTS.md` 维护；本节只维护项目补充与验证要求。

### 5. Proportional Verification

- 验证前按实际改动从 [测试标准](../testing-standards.md#2-verification-levels-mandatory) 选择 `L0-L4`，在计划或进度中记录等级与理由。验证范围、升级条件、命令去重和既有失败处理均以该文档为唯一详细来源，本节不重复维护细则。

## Root Folder Creation Rule

When organizing files and modules:

1. Before creating any new top-level folder in the repository root, confirm with the user first.
2. Prefer existing folders and feature-local colocation by default.
3. If a constant/helper is used by only one file and is tightly coupled to that file's domain, keep it in the same file (or colocated domain file).
4. Extract to a standalone shared file only when it is reused by multiple modules or has clear near-term expansion.

## Parameter Defaults Rule

For function/component calls in this project:

1. If an argument value equals the callee's default value, omit that argument.
2. Pass default-valued arguments only when it improves readability in an exceptional context.
3. In code review, treat "explicitly passing defaults everywhere" as noise and prefer concise calls.

---

## Execution Protocol

实现前必须先输出符合本文件的计划，再按 [第 7 节](#7-output-contract-for-ai) 的输出合同执行；不得直接写代码。

## Required Plan Output

业务实现计划统一按 [第 7 节](#7-output-contract-for-ai) 输出，涵盖业务归类、模块划分、容器及表单选型、复用与文件清单、测试和风险。测试至少包含一条 happy path 与一条 failure/edge case；不再另维护同义的七项清单。

## Hard Constraints

目录与依赖按 [第 6 节](#6-file-placement-convention)，readonly、主题、样式与列表约束按第 3–5 节执行；原业务例外继续按各节适用范围保留，不复制同义摘要。

- Any violation of `docs/ai/development-rules.md` means the plan is invalid and must be regenerated.

## BaseData Defaults (Learned Preferences)

- UI同构优先：列表页先对齐 `/dev/list/table` 骨架与交互，再实现业务差异。
- 最小改动边界：未经明确要求，不修改已有菜单结构和旧页面行为。
- 交互策略：容器先按 `docs/ai/development-rules.md` 第 3.1 节判断：必须独立访问或持续大工作空间用独立页，轻量单目标一步操作用 Modal，其余普通单对象维护用 720px Drawer；容器与 basic/step/advanced 分开选型。
- 文案策略：仅使用用户语义文案，禁止暴露后端实现细节。
- 接口策略：方法与路径严格以 `docs/api/api.md` 为准，不按模板臆断接口。
- 组件策略：业务字段组件优先由用户明确指定（如 Input/Select），再实现。
- 样式策略：编写样式时优先使用 TailwindCSS，尽量减少手写 `style`。
- 本地联调策略：前端默认同源 `/api`，开发环境通过 dev proxy 转发，避免浏览器 CORS。
- 列表检索策略：筛选项变动默认不立即触发查询，请求仅在点击“查询”后触发（重置除外）。

## API 占位与实例化

上文接口策略仍要求遵守 `docs/api/api.md` 登记的明确契约。当前该文件是无业务模板的空占位，不因为空而判定错误，也不表示任意 endpoint 已获确认。模板演示继续使用已有示例 API；衍生项目开始真实接入前，先按 [API 导航](../api/README.md) 填写自己的契约与来源，不能从演示接口推导业务地址、权限或响应。

## 页面实现规则适用范围

以下第 1–8 节承接原页面实现合同，保留编号以便专项文档定位；业务实现与旧页迁移仍按 [任务导航](README.md) 的原权威链选择。模板、业务接口、权限及原项目例外不因规范合并互相替代。

## 1. Goal
让 AI 在这个项目里稳定地做到三件事：
- 先识别业务属于哪个页面类型
- 再复用已存在模板与组件
- 最后按现有规范交付可测试代码

## 2. Mandatory Inputs (每次生成代码前必须读取)
1. `docs/ai/business-map.yaml`
2. `docs/ai/page-recipes.yaml`
3. `docs/ai/page-guardrail-recipes.md`
4. `docs/ai/component-catalog.yaml`
5. `docs/testing-standards.md`
6. `src/routes/routes.config.ts`
7. `src/infrastructure/auth/permissions.ts`

## 3. Engineering Constraints
- 路由、菜单与页面级权限消费走已有 route contract；具体 `PermissionKey`、角色映射和按钮权限必须来自当前业务权威。`src/infrastructure/auth/permissions.ts` 中的内置矩阵仅用于模板演示，不得视为业务授权事实。
- 新页面先参考 `src/pages/templates/*` 的适用示例，运行时优先复用 `src/shared/template-kit/*` 与 `src/shared/components/*`；参考示例不等于导入示例页面或 API。
- 若需求是“从其他项目迁移页面”，优先阅读 `docs/ai/form-migration-rules.md` 或 `docs/ai/list-migration-rules.md`，先做旧新对照清单，再决定是否接入 recipe。
- 标准列表筛选模板必须优先支持字段：`input`、`select`、`date`、`date-range`；可搜索下拉优先通过 `selectProps.showSearch/filterOption/onSearch` 表达。
- 普通筛选项（如 `Input / Select / DatePicker / RangePicker`）禁止使用 `custom` 实现；`custom` 仅用于真正的业务特例字段。
- 页面先按模块拆解（筛选区/内容区/反馈区/权限区），再选组件。
- 标准查询列表页分页必须复用 `src/shared/hooks/use-standard-pagination.ts`，禁止页面内散装实现分页状态。
- 所有标准 Modal 的数值宽度大于等于 `1000px` 时，必须复用 `src/shared/template-kit/standard-modal-rules.ts` 设置 `top: 24px`；`centered`、全屏或已显式声明纵向定位的特例除外。字符串、响应式对象等非数值宽度不得猜测阈值。
- Modal 中的表格统一使用 `middle` 标准密度；弹窗内列表必须复用 `src/shared/template-kit/list/modal-list-rules.ts`，分页保留左下角“共 N 条数据”。复杂选择器等 business override 也必须复用该列表展示合同。
- 有异步请求必须处理 `loading / empty / error / partial`。
- 列表查询默认行为为：筛选项变更不自动触发请求，请求仅在点击“查询”后发送，`重置` 除外。
- 标准列表控制区固定为：筛选动作“搜索设置 → 重置 → 查询”，内容区动作“可见业务动作 → 条件分隔线 → 刷新 → 密度 → 列设置”；刷新按钮必须显示图标和“刷新”文本，分隔线只在前方存在最终可见业务动作时显示。
- 普通创建/编辑/详情复用 `add / modify / readonly`（见 `src/routes/form-route-contract.ts`）；轻量 Modal 只实现实际需要的模式，容器先按第 3.1 节选择。
- 表单模式的 `read / write` 权限键必须由页面通过 `FormPermissionContract` 显式传入；共享 Hook/Recipe 禁止写死 `form.read / form.write` 等模板示例权限。
- 表单类型必须按 `docs/ai/page-recipes.yaml#formTemplateDecisionMatrix` 判别，禁止拍脑袋选型；除非用户主动要求复杂表单或多步骤表单，否则默认基础表单；独立页使用 `BasicCrudFormRecipe`，普通 Drawer 使用 `CrudFormDrawerRecipe`，轻量 Modal 直接组合 `Modal + Form`。
- 模块标题、多 Card、字段数量偏多、远程下拉、上传字段、富文本或普通字段分组都不构成脱离普通表单的理由；若实现者判断必须升级为复杂/多步骤表单，必须先在计划里说明原因并等待用户确认。
- 默认不新建详情页，优先复用表单 `readonly` 模式；独立详情页需满足特例条件。
- 基础 CRUD 表单默认保留必填标识，禁止在基础 recipe 中默认设置 `requiredMark={false}`。
- 全页面表单校验失败时必须滚动到首个错误字段；`BasicCrudFormRecipe` 已默认处理，业务页面不得重复实现。绕过标准 submit、手动调用 `form.validateFields()` 时必须复用 `validateFieldsWithScroll`；短表单或 Modal 不默认强制滚动。
- 所有 API 返回结构必须显式定义 TypeScript 类型。
- 任何新增行为都要补对应测试（最少覆盖 happy path + 1 个失败路径）。
- 新建任意测试文件前，必须先读取 `docs/testing-standards.md`，并按其中分层、命名和最小覆盖清单执行。
- 尽量少写死样式值（颜色、背景、边框、阴影）；优先使用主题 token、组件变量或语义 class，以适配 `light/dark/system`。
- 操作列必须直接展示所有可见操作项；布局禁止依赖运行时测量，必须在开发阶段按全部可达有序动作组合静态计算。计算宽度不超过 `280px` 时单行展示，超过时采用稳定的连续双行切分；最佳双行布局仍超过 `280px` 时必须由审计阻断。
- 同域列表的主标识列和时间列应尽量统一宽度；若同类资源编号列已形成稳定宽度，新页面默认沿用。
- 表格或列表的行内危险操作必须使用 `ListRowActions.confirm` 或行内 `Popconfirm` 实现二次确认；页面级发布和不可撤销批量操作不适用此规则。
- 动态表单中“上移/下移/删除/编号”操作必须复用统一组件 `sort-action-group`，禁止页面内重复散装实现。
- 复杂字段（如 `Cascader/TreeSelect/RemoteSearchSelect`）默认同构复用，禁止无依据降级为 `Input/普通Select`。
- 重置按本页业务合同执行，明确字段与表单外集合、树、上传元数据和动态数组的目标状态；清空式和恢复详情式都要保留，不把 `resetFields()` 等同于完整业务重置。
- 初始化加载相关副作用必须保证依赖稳定：传入 hook/controller 的请求函数默认使用稳定引用（如 `useCallback`），避免重复请求与渲染抖动。
- `mode/id` 等关键路由参数校验失败时，必须提供首层可见错误态与恢复动作，禁止静默失败。
- 二级及更深层级页面（非一级列表落地页）必须使用统一页头组件 `PageHeaderWithBack`（定义于 `src/shared/components/form-page-header.tsx`），包含标题与返回 icon，禁止页面内重复手写返回头部。
- 当页面已使用 `PageHeaderWithBack` 承载主标题时，页面主容器 `Card` 不得重复设置同义 `title`；基础表单页与分步表单页必须去掉主 `Card title`。
- 标准一级列表页主标题由 `StandardListPageRecipe.pageTitle` 承载，并应与 route `title` 保持同义。
- 一级业务 override / 自定义页必须使用 `CustomPageRecipe` 承载内容区主标题；默认标题来自 `AppShell` 暴露的当前 route title，可通过 `title` 显式覆盖，禁止页面内散装手写同义 `Typography.Title`。
- 面包屑只由 `AppShell` 渲染，页面内容区不得重复渲染面包屑；`Card title` 只用于表达内容分区。
- 自定义表单内容容器必须复用 `FORM_CONTENT_ALIGN_CLASS_NAME` 或 `FORM_CARD_BODY_WIDTH_CLASS_NAME`，避免覆盖用户在 `AppShell` 中选择的表单左/中/右对齐偏好。
- 旧页迁移或业务接入中，启用/禁用、状态切换、审核、绑定、过滤等非表单写动作必须冻结请求合同：`endpoint / method / payload 来源 / 完整对象更新还是局部 patch / 状态值映射 / null 与 undefined 处理 / 成功判定`。
- 默认值必须区分三层：用户首屏看到什么、组件/表单内部持有什么值、请求 payload 实际发什么；三层不一致时必须在边界层显式映射。
- 枚举展示必须对未知值兜底，禁止因为后端返回新增枚举或脏值导致空白、崩溃或错误文案。
- 列表页的编辑/表单/详情路由必须使用“列表路径前缀 + 子路径”编排（例如 `.../list/edit`、`.../list/form`），禁止跨级跳到平级路径（例如从 `.../fission-apply-list` 跳到 `.../fission-apply-edit`）；否则会导致左侧菜单高亮失焦。
- 新增或修改跳转时，`navigate/window.open/useCrudFormNavigation` 的目标路径必须与对应列表路由保持同前缀。
- 已按第 3.1 节选择独立页时，列表操作列中用于打开表单、详情或子页面的跳转按钮默认新开页，使用 `window.open(url, '_blank', 'noopener,noreferrer')` 或等价 `target="_blank" rel="noopener noreferrer"`；只有旧页或产品明确要求当前页跳转时才允许例外，并需在实现说明中写明。
- 列表页主创建按钮若语义为“新增/新建某业务对象”，默认不使用 `PlusOutlined` 等加号 icon；文案按业务语义保持“新增/新建<业务对象>”。
- 查询列表页顶部主新增按钮统一使用 `type="primary"`；即使包裹权限守卫，也不得回退为 `color="primary" variant="filled"`。
- 组件库约束：当前项目为 `antd@6`，禁止产出任何已标记 deprecated 的 API/props；若出现冲突，以 Ant Design v6 迁移指南为准完成替换。
- 代码卫生约束：禁止保留未使用的 import/变量；提交前必须通过 ESLint（包含 `unused-imports` 规则）。

## 3.1 表单容器与生命周期（强制）

容器与基础/分步/高级结构分别决策。按以下顺序选择，不因旧 URL、字段数量或旧 UI 习惯跳过判断：

1. 必须独立分享、收藏、访问，或需要持续的大工作空间：独立页，保留合法路由、来源参数和安全新开页。
2. 否则，轻量、单目标、一步结束的输入：页面级 `Modal + Form`，仅实现实际模式，不补造三态、路由或通用 Modal 表单 recipe。
3. 其余普通单对象维护：`CrudFormDrawerRecipe`。独立页由 `BasicCrudFormRecipe` 承载；特殊业务流程保有原 owner，但仍执行适用的容器、布局与关闭合同。

- 所有右 Drawer 固定 `size={720}`，包含表单、详情、教程和示例。仅设计、验收不小于 720px 的桌面窗口，不新增窄窗口适配或测试；其他页面既有适配继续保留。
- Drawer 由组件提供标题、滚动 body 和 footer，不嵌套整页 recipe、页头或固定页级工具条。字段空间按 [drawer-form-layout-rules.md](drawer-form-layout-rules.md) 判断；独立页继续使用第 4 节内容宽度与对齐。
- 普通 Drawer 编辑 footer 为重置、保存；普通 Modal footer 默认一个主提交，header 关闭，不重复取消且不默认加重置。危险确认、审核分支、复制凭据、多种业务提交保留必要动作。
- 查看或没有有效未保存差异时，header、遮罩、Esc 可关闭；存在差异时所有入口共用一次放弃确认，继续编辑保留值。按业务提交纯值与完整回填后的基线比较，回填和改回原值不误报；重置后的差异由原清空/恢复合同决定。
- 普通提交使用同步锁；业务写、上传预处理/上传、富文本图片、附加写入计入 `actionBusy`，禁止关闭和重复写。内层 Modal 通过 `nestedModalOpen` 先消费 Esc；保留局部浮层冲突处理，不新建焦点管理。
- 每次打开挂载独立实例。关闭先 `open=false`，退出动画结束才卸载；父页在此期间固定目标并拒绝新的打开，迟到详情/提交回调和关闭清理只能作用于所属实例。每次打开清理旧输入、校验和请求错误。
- readonly 和 `showActions=false` 隐藏/禁用并硬阻断普通写；只读资料的审核、退款、预览等独立业务动作按原权限和业务状态保留。字段、Form 外集合、树、上传及动态数组仍进入原完整 payload、校验和 reset。
- 基础独立页中 `modeView.showActions` 决定普通操作区显隐，`isReadonly` 同时用于业务阻断态的字段/动作禁用和写保护。不能将编辑态的库存/次数/结构限制误当作查看模式而删掉原禁用动作；实际 readonly 的模式合同仍隐藏普通提交。
- 基础独立页的返回入口在提交同步锁或业务写期间阻断；异步校验晚于实例卸载时，不再启动写入。该保护作用于既有页内入口，不增加全局导航拦截。
- 普通 Drawer 内必要业务确认被取消时，提交返回 `{ cancelled: true }`；释放写锁并保留输入，不显示保存失败或成功、不关闭、不刷新。
- 校验错误就地展示、零写，不进入 API 错误反馈；确定写失败保留输入并通过根级 `App.useApp().modal.error` 展示居中错误 Modal（`centered: true`，关闭仅关闭提示、不关闭抽屉、不自动重试；叠加期间外层抽屉屏蔽 `Esc`/遮罩关闭并暂停焦点约束，抽屉卸载时销毁所属错误弹窗）。结果未知、409、重新认证、operation identity、一次性凭据沿用原领域恢复，不盲目重放。
- 普通 Drawer 确认写成功后立即关闭，通过根级 `App.useApp().notification.success` 在默认 `topRight` 展示非阻塞成功通知（固定 `key` 避免连续保存堆叠、`title` 使用业务成功文案、`duration: 3`、`role: 'status'`），同时每个受影响父内容刷新一次。关闭抽屉与刷新不等待通知关闭，通知关闭也不再读；凭据结果由原专用 Modal 唯一承接，不叠普通成功提示。附加动作可用 `complete()` 共用退出和刷新，反馈仍由原业务 owner 承接。
- 普通 Modal 成功关闭并一次刷新，反馈按有效业务合同；独立页保留适用的“× 留页、确定离页”成功确认。当前页直调 `reload` 与跨标签频道每入口只选一个，不双刷新。
- 刷新失败由父内容持有：保留旧列表、持续显示读取失败，重试仅同一已提交查询，不能误报保存失败或重放 POST/PUT。`onSaved` 负责该读取边界，recipe 接住其 rejection，不改变已成功写结果。
- 不新增全局反馈服务、草稿、URL 同步、导航拦截、乐观更新、配置引擎或无消费者抽象。

## 4. Design Baseline (Authoritative)
以下规则是本项目 UI/UX 的唯一执行标准。

- 状态反馈必须覆盖 `readonly / loading / empty / error / partial`。
- `readonly` 必须禁用重置/保存并硬阻断提交；`BasicCrudFormRecipe` 不默认渲染“查看模式”提示。
- `loading` 必须有明确任务文案，不能只放转圈。
- `empty` 必须说明“为什么为空”并提供一个恢复动作。
- `error` 必须提供可执行恢复动作（重试或返回），禁止死路提示。
- `partial` 必须有告警语义和“重载完整数据”动作。
- Query 状态文案必须页面语义化，禁止跨页面复制同一句文案。
- 默认详情展示复用表单 `readonly`；仅当信息结构与编辑结构显著不同时才允许独立详情页。
- 列表筛选区禁止因散装自定义字段导致桌面端换行或错位；模板字段应保证同行布局稳定。
- `Card` 边界按区域之间的操作关联确定：直接联动、共享查询或选择上下文的同一工作区优先共用一个 Card，并保留内部列布局和业务分区；同一业务对象、同页展示或共用保存按钮不能单独作为合并依据。具体布局与间距见 [Card 分区布局规范](page-guardrail-recipes.md#21-card-分区布局)。
- 纵向排列且职责独立的表单、详情模块保留各自容器；顶部指标、独立图表和审核记录保留独立展示边界。不得仅因多列布局、Card 数量较多或希望压缩空间而合并。
- 独立编辑页/表单页默认使用单列布局，优先沿用基础表单页的 `compact` 窄栏单列基线；只有旧页合同明确要求、字段密度过高，或存在复杂审核/编辑器混排等业务 override 场景，才允许显式使用双列/多列，并在实现说明中写明例外原因。
- `BasicCrudFormRecipe` 接入页默认不传 `contentWidthPreset`，等同 `compact`（最大宽度 800px）；富文本不单独触发 `wide`。单 Card 内容命中单行表单项超过 3 个的动态表单、多层级动态表单、或列数大于等于 4 个的列表时，才可显式声明 `wide`（最大宽度 1200px）。`full` 不设置最大宽度，仅用于工作台/编排器/矩阵/画布/超宽批量编辑等 `wide` 仍明显影响操作效率的模块，必须特殊声明。
- 普通表单允许通过 `BasicCrudFormRecipe` 的标准分区能力承载模块标题；禁止因为出现“基本信息/考试信息/资质信息”等模块标题就改用复杂表单或页面内散装分组。
- 多 Card 表单页的外层 Card 必须保持页面全宽；`compact/wide` 宽度限制应按每个 Card 独立判断并落在 Card body 内容区或 Card 内表单内容容器上，不得挂在包裹多个 Card 的 Form 根节点上。
- 普通单列编辑页字段控件默认填满表单内容列；禁止用 `md:!w-[360px]`、`md:!w-[480px]` 等字段级固定宽度替代模板内容宽度。
- 主题必须支持 `light / dark / system`，并使用同一主题上下文。
- 新增样式优先使用 Ant Design token 或语义化 CSS 变量；避免硬编码颜色、背景、边框、阴影。
- 若出现临时硬编码样式，必须在 `TODOS.md` 记录迁移任务。
- 可访问性基线：键盘焦点顺序与视觉顺序一致，状态文案可被屏幕阅读器清晰理解。
- 同一页面同一时刻可见的 `primary` 按钮默认不超过 2 个；若页面只有一个明确主流程，仍应优先只保留 1 个主焦点按钮。
- 同一操作分区内默认只保留 1 个 `primary`；返回、重置、复制、导出、查看规则、打开弹窗等次级动作默认使用普通按钮、链接按钮或文本动作，不得与主流程动作抢夺视觉焦点。
- 导入/导出区域中的“下载模板/下载导入模板”按钮统一使用 `type="link"`，保留 Button 默认内边距，不配 icon，并紧跟在对应导入/导出按钮右侧。
- 列表 Result 错误态的“重试/重新加载”按钮，以及空态的“重置筛选/重新筛选”按钮，使用默认 Button，不使用 `type="primary"`。
- 若同一页面确需出现 3 个及以上 `primary` 按钮，必须在实现说明中写明原因与分区边界，不能默认生成。
- 操作列不再按宽度预算折叠隐藏操作项；所有可见操作项默认直出，并在开发阶段静态选择单行或连续双行布局，不得以运行时测量结果控制列宽或换行。
- 反馈语义必须分层：轻量结果用 `message`；表格或列表的行内危险操作使用行内 `Popconfirm`；页面级发布和不可撤销批量操作等强确认写操作使用 Modal。同类行为在同页面保持一致。
- 二级及更深层级页面必须展示“标题 + 返回 icon”统一头部，交互与样式以 `PageHeaderWithBack` 为基线。
- 动态表格、远程下拉、多选器、上传、富文本等运行时交互必须至少覆盖一次真实交互验证，不能只做静态渲染断言。

## 5.1 操作列固定宽度规则（强制）

详细口径见 `docs/ai/list-column-width-rules.md`。本节保留必须遵守的摘要规则。
1. 固定计算口径：
- 2 个汉字 = 28px（14px/字）
- 4 个汉字 = 56px（14px/字）
- `Divider` 分隔占位默认 17px（需计入）
- 额外余量默认 +16px（非特殊场景不扩大）
- 操作列支持的固定宽度上限为 `280px`；超过单行上限时必须先按连续动作顺序计算最佳双行切分

2. 计算基线：
- 以全部可达有序动作组合计算（含权限放开、状态分支命中）；单行超过 `280px` 时对每个组合做稳定连续双行切分
- 对互斥按钮（如“启用/禁用”“通过/驳回”）按单分支计入，不得把互斥分支叠加为同屏宽度
- 使用 `Divider` 分隔时，必须计入分隔占位，不得只按文案估算
- 双行只允许在相邻动作之间切分，不得隐藏、重排或插入“更多”；取让较宽一行最小的切分点，并在并列时取更早切分点

3. 代码要求：
- 页面以静态动作宽度组合调用 `resolveActionColumnLayout`，并把同一结果的 `mode`、`maxRowContentWidth` 和 `columnWidth` 同步传给行操作与表格列
- 动作 key、`contentWidth` 与可达组合必须完整且相互一致；动态文案或无法静态声明宽度的自定义 render 必须进入人工和 Browser Mode 复核
- 两行仍超过 `280px` 属于不支持，禁止运行时裁剪或静默降级

## 6. File Placement Convention
- 参考示例: `src/pages/templates/`，仅承载可运行的模板页面及其示例 API、示例数据，不放正式业务模块。
- 新业务页面: `src/pages/<domain>/`；项目已有清晰的业务目录时沿用其结构，不强制增加目录层级。
- 业务 API、局部组件、类型和测试: 优先与业务页面同目录，例如 `src/pages/<domain>/api.ts`。
- 运行时复用逻辑: `src/shared/template-kit/`；通用组件: `src/shared/components/`。
- 业务模块不得直接导入 `templates` 中的示例页面、示例 API、示例数据或示例权限；接口、路由和权限合同必须来自当前项目的业务权威。
- 模板示例不得依赖具体业务模块；确需运行时共享的能力应放入 `shared`，不以示例文件作为公共依赖。
- 示例路由注册、示例测试及示例 MSW handler 可引用示例文件；迁移已有业务目录时保留 URL、菜单、接口和权限行为，仅调整文件位置与引用。
- 路由配置: `src/routes/routes.config.ts`；示例路由路径不是业务路由约定。

## 7. Output Contract for AI
AI 在输出实现方案时，必须包含：
1. 业务归类（对应 business domain / recipe）
2. 页面模块划分（至少标出筛选区/内容区/反馈区/权限区中适用项）
3. 表单选型结论（基础/分步/高级）及判别依据
4. 分别列出参考示例与实际复用的现有代码
5. 将新增或修改的文件列表
6. 测试计划（至少 2 条）
7. 风险点（权限、参数、空态、错误态、主题适配）
8. 是否使用标准筛选模板字段，若没有，原因是什么
9. 是否复用 `readonly` 表单作为详情展示
10. 操作列宽度按哪组可见动作计算
11. 是否覆盖参数非法、权限分支、查询交互三个关键风险点

## 8. Rejection Rules
如果 AI 方案出现以下任一项，视为不合格并重做：
- 将正式业务模块放入 `src/pages/templates/`，或把示例页面/API/权限当作业务依赖
- 新造一个和 template-kit 重复的控制器
- 忽略权限声明
- 忽略 `mode` 参数校验
- 页面只实现 happy path，没有异常/空态
- 表单类型选择没有给出判别依据
- 出现大量硬编码样式且未考虑深色模式
- 普通筛选项使用 `custom` 实现
- 日期范围使用 `custom + RangePicker`
- 基础 CRUD 表单默认关闭必填标识
- 操作列宽度没有固定常量或没有注释说明计算过程
- 只做类型通过，没有验证关键跳转链路
