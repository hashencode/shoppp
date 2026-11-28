# Legacy Page Migration Error Patterns

本文记录迁移时高频出错点，用于方案评审和 PR 自检。

## 1. 查询触发漂移

症状：筛选项一变化就请求，或重置后分页/筛选状态不同步。

处理：

- 标准列表接入 `useTemplateListController`
- 筛选变更只更新本地 filter state
- 查询按钮提交后才触发请求，重置走 `resetAll`

## 2. 请求竞态

症状：快速切换筛选或刷新时，旧请求覆盖新请求。

处理：

- 使用模板请求控制器或 `useLatestRequest`
- 只让最后一次请求写入页面状态
- refresh/reload 需要明确 loading 与错误归属

## 3. 重置不完整

症状：表单字段已重置，但树、搜索关键字、分页、临时缓存仍保留旧值。

处理：

- 表单页使用 `useDynamicFormReset` 或显式 `resetAll`
- 列表页重置需覆盖 filter、pagination、selection、临时状态
- 每个复杂局部状态都要进入迁移对照清单

## 4. 权限分层混乱

症状：页面可进但按钮误显，或只读模式仍能触发写操作。

处理：

- 页面级权限使用 `PermissionKey`
- 按钮级权限在 action spec 或页面逻辑中单独表达
- `readonly` 必须 UI 禁用且行为硬阻断

## 5. 操作列宽错误

症状：行操作被浏览器任意换行、表格横向跳动、单双行和列宽不同步，或操作列通过裁剪/“更多”隐藏超限动作。

处理：

- 按 `docs/ai/list-column-width-rules.md` 列出全部可达有序动作组合与静态内容宽度
- 标准 recipe 使用 `resolveActionColumnLayout` 同步得到 mode、行预算、列宽和 `scroll.x`
- 单行超过 `280px` 时只做稳定连续双行切分；最佳双行仍超限时停止迁移并重设交互，不得裁剪、隐藏或重排
- 当前记录隐藏部分动作后可回到单行；检查两行边界没有多余 `Divider`

## 6. 路由前缀丢失

症状：从列表跳转表单后左侧菜单高亮丢失。

处理：

- 编辑/查看/新增路径使用“列表路径前缀 + 子路径”
- `navigate`、`window.open`、表单导航 helper 的目标路径保持同前缀

## 7. 复杂字段降级

症状：来源页是远程搜索或树选择，新页被简化成普通输入，导致回填或提交语义变化。

处理：

- 远程搜索优先使用 `RemoteSearchSelect`
- 树或级联选择优先使用 Ant Design 原生组件和结构化 adapter
- 无法等价迁移时，标注 `business override`，不要沉淀为 starter 通用组件

## 8. 验证只覆盖 happy path

症状：类型通过但错误态、空态、权限态没有验证。

处理：

- 每个迁移页至少覆盖 happy path + 失败或边界路径
- 涉及权限时至少点测有权限与受限账号
- 涉及路由参数时必须覆盖非法参数态

## 9. 写动作请求合同误判

症状：启用/禁用、状态切换、审核、绑定、过滤等按钮能点，但接口报参数缺失、校验失败，或保存后丢字段。

处理：

- 先确认旧页请求体是完整对象更新还是局部 patch。
- 对每个非表单写动作冻结 `endpoint / method / payload 来源 / 状态值映射 / 成功判定`。
- 至少补一条测试断言请求体字段集合，避免把完整对象保存接口误迁成 `{ id, status }`。

## 10. 核心动作存在性被主键/条件混绑吞掉

症状：页面能打开、权限也对，但删除、编辑、营销设置、审核等关键按钮直接消失；常见于列表行只有 `questionId/modelId/orderId` 没有通用 `id`，或旧页允许局部记录、`uploadFlag` 等 legacy 可空字段缺失时仍展示动作的场景。

处理：

- 核心动作默认先按权限、模式和旧页条件决定展示，再在执行阶段消费业务主键或 fallback key。
- 不要把 `visible`、`disabled`、`execute key` 混成同一条判断，也不要把 `record.id`、`typeof uploadFlag === 'number'` 直接当作动作展示前提。
- 至少补一条“缺少通用 `id` 但业务主键存在时动作仍可见/可执行”或“legacy 可空字段缺失但旧页仍显示动作”的回归测试。

## 11. 标题来源漂移

症状：外层已显示页面名，内容区或首个 Card 又重复同名标题；或测试为了证明页面加载成功，反向要求保留重复标题。

处理：

- 先确认主标题来源：标准一级列表页走 `StandardListPageRecipe.pageTitle`，一级业务 override / 自定义页走 `CustomPageRecipe` 默认读取 route title，二级表单页走 `PageHeaderWithBack`。
- `Card title` 只表达内容分区。
- 测试改断言业务内容、关键控件或状态块，不用页面主标题证明加载成功。

## 12. 局部校验被误迁成局部提交

症状：页面保存成功，但未参与必填校验的普通字段、隐藏主键或上传字段没有进入请求，编辑后表现为字段不更新、被清空或回退到旧值。

处理：

- 分别冻结旧页的“校验字段集合”和“实际提交对象”，不要根据校验 API 的返回形态推断提交合同。
- 旧页 `validateField(nameList)` 后若提交完整 `formData`，新页应先执行局部校验，再读取完整 form store 组装 payload。
- 禁止直接把 `validateFields(nameList)` / `validateFieldsWithScroll(form, nameList)` 的返回值当完整 payload，除非接口合同明确是局部 patch。
- 补充请求 payload 全字段精确断言，并覆盖局部校验失败时不发送请求。

## 13. 表单校验失败被误报为请求失败

症状：必填项为空时字段已标红，但页面同时提示“请求失败，请稍后重试”“审核提交失败”等网络或接口异常；长表单也没有滚动到错误位置。

处理：

- `validateFields()` 的拒绝值是包含 `errorFields` 的普通对象，禁止依赖 `instanceof Error` 或字段文案关键词识别。
- 校验和请求共用 `try/catch` 时，先用 `isFormValidationError(error)` 分流并结束当前提交，其余异常才进入请求失败处理。
- 全页面手动校验统一复用 `validateFieldsWithScroll`；标准 submit 使用 `scrollToFirstError={FORM_ERROR_SCROLL_OPTIONS}`。
- 回归测试同时断言校验失败不调用写接口、不显示请求失败提示；长表单还要断言首个错误字段获得定位或焦点。

## 14. P41：业务状态限制被扩大

症状：旧页只锁一个字段或动作，新页却把父 Form、整页或无关自定义控件一起禁用；或把执行主键并入 `visible`，导致授权动作静默消失。

处理：

- 按 `add / modify / readonly × 业务状态 × 权限 × 关键主键` 冻结字段和动作合同，分别记录 `visible / disabled / readOnly / execute key / fallback key / reset / payload`。
- 把限制收回旧合同明确要求的最小字段/动作边界；自定义控件是否接收 `disabled` 必须逐项取证，不能假设继承父 Form。
- 测试操作真实控件并断言保存 payload 与 reset；旧证据不足时标记 `uncertain`，不改生产逻辑。

## 15. P42：排序只迁 UI、未迁持久化合同

症状：拖拽或上下移动后页面顺序正确，但保存请求缺少业务顺序、基数或范围错误，刷新后顺序反弹。

处理：

- 从每个重排入口追到写接口和 reload，冻结 identity、0 基/1 基/分页偏移/数组顺序、全量或增量提交、嵌套层级与失败恢复。
- 共享组件只返回完整重排数组；消费页保存边界或 API adapter 按本页证据生成业务顺序。
- 测试完整重排数组、精确 payload 与 reload；禁止用一个全局 `sort` 规则覆盖所有页面。

## 16. P43：目录批量上传被当成普通 Upload 或 unknown 后直接重试

症状：同一目录选择的逐文件回调重复启动解析；relative path 丢失；本地、远端和逐行错误混成一个结果；重选后旧校验覆盖新批次；文件无上限并发上传；业务提交 timeout 后重新开放确认按钮并再次发送非幂等请求。

适用前提：同时存在目录选择、多阶段校验/上传和一次批量业务提交。普通附件字段、单文件替换与不含目录语义的 Excel 导入不适用。

处理：

- 父流程保存原始批次并按 `files` 所有权去重回调；保留 relative path，重选时递增 generation/request，使旧解析、校验和上传结果失效。
- 分层保存 errors、warnings 与 row-level errors；阻断错误禁止提交，文件上传使用明确并发上限。
- 区分 `success / partial / unknown`：partial 的补偿由业务接口定义；正式业务请求开始后的 unknown 禁止盲目重放，只能使用业务 adapter 明确提供的只读对账。关闭本地会话不等于撤销请求。
- 参见 `shared-capability-sync.md#directory-batch-upload-contract`。该候选 `local consumer = none`；relative path、分层校验、受限并发和 success/partial 为 `implementation-tested`，generation/request 的完整迟到时序及目录 unknown 禁重放为 `implementation-untested`。
- 论文文件名、Excel 列、身份字段、固定大小/数量、课程章节、endpoint、payload、权限和领域状态只属于消费页 exclusions，不得迁入默认合同。

## 17. P44：嵌套编辑器用陈旧整包覆盖父工作态或服务端目标

症状：子编辑器持有并提交打开时的完整聚合快照，覆盖父页未保存排序、删除或其他字段；保存前不检查目标已被父页或其他会话修改/删除；成功后用完整响应替换父 working state；POST timeout 后直接再次保存。

适用前提：完整聚合对象替换接口、父页未保存 working state、嵌套目标独立保存和父子/服务端覆盖风险必须同时存在。普通单 owner `Form.List`、局部 patch、目录批量上传与单一 owner Modal 不适用。

处理：

- 父宿主作为唯一 owner，分离 server baseline 与 working state；子编辑器只提交目标草稿和保存意图。
- 保存前读取最新 baseline，预检打开快照相对父 working target 与最新 server target 的冲突，并只替换最新 baseline 中的目标；使用同步锁让预检、保存、对账和父子写操作互斥。
- 明确成功后只按稳定 ID 把 canonical target 合并回 working state；新增目标只用响应 ID、ID 差集或唯一标准化指纹确认，不按名称、数组末位或顺序猜测。
- POST 前确定失败可保留输入重试；POST 已发且 unknown 时只允许 GET 对账，不得盲目重放。GET→POST 仍有竞争窗口，严格并发安全依赖后端条件写或目标级接口。
- 参见 `shared-capability-sync.md#aggregate-nested-editor-concurrency`。该候选 `local consumer = none`；baseline/working state 分离、服务端目标冲突、同步锁和目标级合并为 `implementation-tested`，父 working target 双侧预检及 POST unknown 禁重放为 `plan-only`。
- 课程章节、论文文件名、Excel 列、身份字段、endpoint、payload、权限、领域状态、指纹字段与 version 策略不得进入默认合同。
