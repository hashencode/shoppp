# 后台页面防错骨架接入规范（第一期）

## 1. 文档定位

### 1.1 目标
这份文档用于约束当前项目的标准后台页如何优先复用 `recipe + spec + contract`。

当前收敛以下页面：
- 标准查询列表页
- 弹窗内轻量列表
- 基础三态表单页（`add / modify / readonly`）
- 分步表单页
- 一级业务 override / 自定义页的页头外壳

### 1.2 适用范围
- 页面类型：标准查询列表页、基础三态表单页、分步表单页、一级业务 override / 自定义页
- 技术基线：`src/shared/template-kit/*`
- 当前 recipe：
  - `StandardListPageRecipe`
  - `ModalListPageRecipe`
  - `BasicCrudFormRecipe`（已选独立页）
  - `CrudFormDrawerRecipe`
  - `StepFormRecipe`
  - `CustomPageRecipe`

### 1.3 非适用范围
以下场景默认判定为 `business override`，暂不强行进入第一期标准骨架：
- 重交互工作台或复杂聚合页
- 依赖复杂字段能力块的页面（如权限树、复杂弹窗选择器、强动态字段）
- 请求源显著超出标准列表/表单生命周期的页面
- 布局层级明显突破标准骨架的页面
- 仅出现一次的高级动态表单页（例如动态成员表、跨卡片错误汇总、复合工具条）

## 2. 第一阶段架构

```text
业务页
  -> spec
  -> recipe
  -> template-kit 底座
  -> route / permission / api contracts
```

分层职责：
- `spec`：声明当前页面的结构化接入对象
- `recipe`：固化标准页布局、状态、权限和请求生命周期
- `template-kit` 底座：承载 controller、state gate、navigation 等基础能力
- `business override`：显式承接第一期 recipe 之外的特例逻辑

### 2.1 Card 分区布局

Card 边界按操作关联判断：直接联动、共享查询或选择上下文的区域优先归为同一工作区；同一业务对象、同页展示或共用保存按钮不能单独作为合并依据。

| 场景                                       | 布局方式与保留内容                                                   |
| ------------------------------------------ | -------------------------------------------------------------------- |
| 分类树、目录选择与对应内容                 | 共用一个 Card，保留内部列布局、选择上下文及内容区的查询与列表分区    |
| 编辑与实时预览                             | 共用一个 Card，保留编辑区业务分区、预览尺寸及已有吸顶行为            |
| 纵向排列且职责独立的表单或详情模块         | 保留独立 Card，不因属于同一记录或共用保存入口就合并                  |
| 顶部指标、独立图表、审核记录等独立展示区域 | 保留展示边界，不随主工作区合并；指标之间是否归组需按实际职责另行判断 |

分隔与间距：

- 同一工作区的左右区域用竖线分隔，上下区域用横线分隔，分割线沿用主题 token 或语义化 CSS 变量。保留业务分区标题和操作入口；仅承担装饰外壳的内层 Card 可改为轻量分区，具有独立操作或状态的子模块继续保留必要容器。
- 标准查询列表的 16px 内边距、可选区域省略及特殊插槽位置统一遵循 [第 3.1 节](#31-standardlistpagerecipe)，不在本节重复定义。
- 编辑与预览场景可参考 24px 区域内边距；这是场景参考，不是所有表单的统一要求。保留字段、标题与操作区之间的合理间距，不以减少 Card 数量或最小化间距作为验收目标。
- 分区自行提供内边距时，外层 Card body 不再重复叠加内边距；已用分割线划分的并排区域不额外保留原 Card 之间的外部间隙。表单内容宽度与对齐继续遵循第 3.2 节。

布局归组保留原有功能与交互，以及预览吸顶、局部滚动等行为。验证级别沿用 [testing-standards.md](../testing-standards.md)；涉及吸顶、滚动、宽度或溢出的调整须用真实浏览器验证实际效果，不能仅凭 class 断言确认。

## 3. 可用 recipe

### 3.1 `StandardListPageRecipe`
适用于：
- 标准查询列表页
- 筛选区 + 内容区 + 状态反馈 + 权限动作结构稳定的页面

必须固化的模块：
- `filter`：统一筛选区；筛选变化不自动请求，只在点击“查询”后触发
- 宽筛选控件（如日期时间范围）通过字段 `colProps` 声明响应式占列，例如 `{ xs: 24, sm: 24, md: 16, xl: 12 }`；Recipe 按可见字段的实际跨度定位查询动作。窄屏仍需验证控件内容可读，不以占列配置代替实测。
- `content`：统一标题、卡片、工具栏、表格、分页；工具栏中的列设置面板由底座统一渲染，业务页只传结构化列配置；筛选动作顺序固定为“搜索设置 → 重置 → 查询”，内容工具顺序固定为“可见业务动作 → 条件分隔线 → 刷新 → 密度 → 列设置”
- `feedback`：统一 `loading / empty / error / partial`
- `permission`：页面级 permission 与按钮级动作分层

列表布局：

- 查询区、可选业务摘要区与列表区共用一个 `Card`，各区域内边距为 16px，区域之间使用主题色横线分隔；没有查询字段时不渲染查询区及对应分割线。
- 中间业务摘要保留在查询与列表之间；无摘要内容时插槽返回 `null`，不留下空白分区。列表分区标题、动态选择标题、批量操作和工具栏仍位于列表顶部。
- 页面主标题、顶部指标及 `renderBeforeFilter` 内容保持在 Card 外；`renderAfterContent` 及其抽屉、弹窗保持在 Card 外，继续沿用原有刷新合同。独立安全确认、凭据结果或写入恢复反馈沿用页面原有 owner，不作为业务摘要归入列表。
- 合并容器不改变搜索设置偏好、查询/重置、权限、状态反馈、分页、列宽、表格密度和虚拟滚动。

### 3.2 `BasicCrudFormRecipe`
适用于已按 `development-rules.md` 第 3.1 节选择独立页的：
- `add / modify / readonly` 共用一套表单结构
- 详情默认复用 `readonly` 表单展示

必须固化的模块：
- `content`：统一页头、主卡片、字段区、固定底部操作条
- `feedback`：统一参数错误态、详情错误态、提交成功/失败反馈、只读阻断
- `permission`：`read / write` 与 `add / modify / readonly` 模式映射

校验滚动：
- 通过 `BasicCrudFormRecipe` 标准 submit 提交时已内建首个错误字段滚动，业务页面无需额外处理
- 自定义操作栏、分字段保存等流程若直接调用 `form.validateFields()`，必须改用 `validateFieldsWithScroll(form, ...fields)`，避免绕过 Form 的 `onFinishFailed / scrollToFirstError`
- 短表单、Modal 或局部表单不默认强制滚动；确有长内容和滚动容器时再显式复用共享工具

校验错误与请求错误分流：
- AntD 的 `validateFields()` 校验失败值是包含 `errorFields` 的普通对象，不保证满足 `instanceof Error`
- 手动校验与 API 请求共用一个 `try/catch` 时，必须先用 `isFormValidationError(error)` 识别校验错误并结束当前提交；只有其余异常才能进入请求错误归一化和失败反馈
- 禁止通过 `error.message` 中是否包含 `required`、`请选择`、`请输入` 等文案判断校验错误
- 保存回归测试至少覆盖：校验失败不调用写接口、不显示请求失败提示；全页面长表单还要验证首个错误字段获得定位或焦点

页面级最小处理形态：

```ts
try {
  await validateFieldsWithScroll(form)
  await saveForm(form.getFieldsValue(true))
} catch (error) {
  if (isFormValidationError(error)) {
    return
  }

  const normalizedError = normalizeApiError(error)
  void message.error(normalizedError.message)
}
```

内容宽度：
- 默认不传 `contentWidthPreset`，等同 `compact` 窄栏单列基线，最大宽度 800px
- 富文本不单独触发 `wide`；单 Card 内容命中单行表单项超过 3 个的动态表单、多层级动态表单、或列数大于等于 4 个的列表时，才可显式声明 `wide`，最大宽度 1200px
- `full` 不设置最大宽度，仅用于工作台、编排器、矩阵、画布、超宽批量编辑等 `wide` 仍明显影响操作效率的模块，必须特殊声明
- preset 无法表达的特例才使用 `maxWidthClassName`，并在实现说明中写明原因
- 普通单列编辑页字段控件默认填满表单内容列，禁止用字段级固定宽度替代模板内容宽度
- 多 Card 表单页保持外层 Card 全宽；宽度 preset 按每个 Card 独立判断，只作用于 Card body 或 Card 内表单内容容器，不作用于包裹多个 Card 的 Form 根节点
- 自定义内容容器、Card body 或模板页若手动控制宽度，必须复用 `FORM_CONTENT_ALIGN_CLASS_NAME` / `FORM_CARD_BODY_WIDTH_CLASS_NAME`，不得手写 `mx-auto` 或左右 margin 覆盖用户的表单对齐偏好

### 3.2.1 普通 Drawer / 轻量 Modal 表单

先按 `development-rules.md` 第 3.1 节判断容器，再选基础/分步/高级结构。普通 Drawer 用 `CrudFormDrawerSpec` + `CrudFormDrawerRecipe`，字段空间读取 `drawer-form-layout-rules.md`；示例 `templates/form/overlay-form-page.tsx`。

页面提供完整 payload、纯值 dirty 基线、业务 reset、`actionBusy` 和 `nestedModalOpen`。父页固定 session、退出后卸载；recipe 持有关闭、普通成功和一次 `onSaved`。读取失败由父内容持有并只重试读取，凭据/审核等原结果 owner 保留。

轻量 Modal 直接组合 `Modal + Form`，只实现实际模式，不新增通用 Modal 表单 recipe；常规 footer 和生命周期均消费第 3.1 节，不用整页固定工具条。

### 3.3 `ModalListPageRecipe`
适用于：
- 弹窗内承载的轻量列表
- 需要标准筛选、分页、表格状态，但不需要整页标题/路由壳子的列表

必须固化的模块：
- `filter`：复用标准筛选字段和查询/重置行为
- `content`：统一表格、分页、空态、错误态
- `density`：固定使用 Ant Design `middle` 标准表格密度
- `pagination`：复用 `buildModalListTableProps`，在列表左下角展示“共 N 条数据”
- `position`：遵守通用 Modal 合同，数值宽度大于等于 `1000px` 时复用 `buildStandardModalProps`，统一设置 `top: 24px`

复杂选择器或跨多步状态机若判定为 business override，只是不接入完整 recipe；表格密度与分页总数仍必须复用 `src/shared/template-kit/list/modal-list-rules.ts`，宽弹窗位置复用 `src/shared/template-kit/standard-modal-rules.ts`。
独立无分页 Modal 表格至少复用 `MODAL_LIST_TABLE_SIZE`，不得回退为 `small`。

不适用于：
- 需要独立路由、页面权限和主工具栏的完整列表页
- 复杂选择器或跨多步状态机的业务弹窗

### 3.4 `StepFormRecipe`
适用于：
- 自然分为 2-5 个阶段的分步表单页
- 后续步骤依赖前一步数据确认

必须固化的模块：
- `content`：统一页头、步骤条、表单容器、阶段操作区
- `feedback`：统一步骤切换与完成态承载区
- `flow`：仅收敛步骤骨架，不隐式接管业务状态机

### 3.5 `CustomPageRecipe`
适用于：
- 一级路由下的业务 override / 自定义页
- 工作台、生成器、复杂组合页等不适合 `StandardListPageRecipe` 的页面
- 需要内容区主标题，但不应在页面内散装手写 `Typography.Title` 的页面

必须固化的模块：
- `content`：统一外层间距、内容区主标题和可选右侧扩展操作
- `route meta`：默认从 `AppShell` 注入的当前 route title 获取标题
- `breadcrumb`：只读取 route meta 供页面判断，不负责渲染；面包屑仍由 `AppShell` 统一渲染

可用 slot：
- `title`：覆盖默认 route title
- `titleHidden`：用于嵌入式或特殊场景隐藏内容区主标题
- `extra`：承载页头右侧操作
- `onBack`：需要返回动作时复用 `PageHeaderWithBack`

### 3.6 高级表单页（当前不进入第一期 recipe）
适用于：
- 动态字段块较多
- 页面同时包含多卡片业务区、跨区错误汇总、动态表格编辑或复杂联动

当前结论：
- 第一阶段不提供 `AdvancedFormRecipe`
- 统一按 `business override` 处理

原因：
- 当前仓库只有一个高级表单样本，未达到“至少出现 3 次”的晋升条件
- 差异主要来自业务状态与动态字段能力，而不是单纯页面壳子
- 过早抽象容易把复杂度转移到一层看似通用、实际不稳定的 recipe 上

## 4. spec 接入规则

### 4.1 只允许结构化 spec，不允许散装 props
标准页接入必须通过：
- `StandardListPageSpec`
- `BasicCrudFormSpec`（独立页）
- `CrudFormDrawerSpec`（普通 Drawer）

禁止做法：
- 直接在业务页重复拼装 `controller + state + toolbar + table + action bar`
- 为了临时接入，在 recipe 上继续堆大量无边界 props

### 4.2 有限 slot，禁止通用逃生口
第一期仅允许语义明确的 slot，例如：
- `toolbarExtra`
- `renderAfterContent`
- `renderAfterForm`

禁止做法：
- `renderAnything`
- `beforeRender`
- `afterRenderEverything`
- 大范围 `customNode` 注入

如果页面差异已经超出有限 slot，可直接判定为 `business override`。

## 5. 第一阶段 contract

### 5.1 状态反馈 contract
标准页必须统一承接这些状态：
- 列表页：`loading / empty / error / partial`
- 表单页：参数错误、详情加载错误、提交成功/失败、只读阻断

要求：
- 状态文案必须页面语义化
- 状态必须带恢复动作，不能只显示提示

### 5.2 权限 contract
统一分层：
- 页面级权限：`PermissionKey`，具体权限键与角色映射来自当前业务权威；脚手架内置值仅用于模板演示
- 按钮级权限：业务动作自行声明
- 表单模式权限：`readonly -> read`，`add/modify -> write`；页面通过 `FormPermissionContract` 显式传入，共享 Hook/Recipe 不写死示例权限键
- 按钮权限必须以后端按钮权限契约为依据；没有按钮 ID、`isBtn` 或等价后端按钮权限数据时，不得按“写操作”或 `*.write` 自行推导按钮隐藏/禁用。
- 若后端按本项目契约明确页面内没有按钮权限控制（例如按钮权限列表为空、无按钮权限字段、或约定的空值语义），前端默认不额外增加页内按钮权限控制。
- 前端权限守卫只负责路由、菜单和动作可见性等体验控制；受保护接口必须由后端执行授权校验。

禁止做法：
- 在页面里叠加拍脑袋 role 判断覆盖旧逻辑
- 同一按钮同时依赖多套无文档约束的权限口径
- 在缺少后端按钮权限依据时，用本地 `*.write`、路由写权限或操作语义推导页面内按钮权限。

### 5.3 `resetAll contract`
按当前页面业务合同定义 reset 的全部目标状态：字段、Form 外集合、树、上传元数据、动态数组及相关局部状态。保留原清空式或恢复详情式行为，不统一强行清空；列表仍按其筛选/分页 resetAll 合同执行。仅调用 `form.resetFields()` 不能证明合同完整。

### 5.4 请求生命周期 contract
第一期 recipe 只允许显式请求源：
- initial load
- query submit
- resetAll reload
- detail fetch
- save submit
- explicit refresh

禁止 recipe 隐式新增请求源。

### 5.5 标题来源 contract
页面主标题只保留一个来源：
- 标准一级列表页：由 `StandardListPageRecipe.pageTitle` 承载，并与 route `title` 保持同义。
- 一级业务 override / 自定义页：由 `CustomPageRecipe` 承载内容区主标题，默认读取 `AppShell` 注入的当前 route title。
- 独立二级、表单、详情、子列表页：通过 `PageHeaderWithBack` 承载标题与返回动作；Drawer/Modal 由容器承载标题，不嵌套页头。

面包屑只允许由 `AppShell` 统一渲染。禁止在页面内容区再散装手写与 route/title 同义的 `Typography.Title`，也不要给首个主 `Card` 设置同义标题造成双主标题。`Card title` 只用于表达内容分区，例如“基本信息”“列表明细”。

## 6. 晋升规则
只有满足以下条件，能力才允许从业务特例晋升到 recipe 或后续 field block：
- 至少出现 3 次
- 错误模式稳定重复
- 跨业务域可复用

不满足时，保持业务特例实现，不要为了“看起来通用”提前上升抽象。

当前明确保留为 `business override` 的样本：
- `src/pages/templates/form/advanced-form-page.tsx`

## 7. 接入清单

### 7.1 标准列表页
- [ ] 已确认页面属于标准查询列表页，而不是特例工作台/复杂聚合页
- [ ] 业务页通过 `StandardListPageSpec` 接入
- [ ] 页面内容区未重复渲染与 route `title` 同义的主标题或主 `Card title`
- [ ] 查询只在点击“查询”后触发
- [ ] 搜索设置位于重置和查询之前，刷新显示图标和文本，业务动作可见时才显示工具栏分隔线
- [ ] `empty / error / partial` 都有统一出口
- [ ] 新增/编辑/查看容器已按第 3.1 节选定；已选独立页的跳转保持同前缀、安全新开页
- [ ] 重置走统一 `resetAll`

### 7.1.1 弹窗内轻量列表
- [ ] 已确认列表不需要独立路由和整页布局
- [ ] 业务页通过 `ModalListPageRecipe` 接入
- [ ] 筛选、分页、空态、错误态与整页列表保持一致
- [ ] 表格通过 `buildModalListTableProps` 使用 `middle` 标准密度并在左下角展示总数
- [ ] 独立无分页 Modal 表格至少复用 `MODAL_LIST_TABLE_SIZE`
- [ ] 数值宽度大于等于 `1000px` 的 Modal 通过 `buildStandardModalProps` 设置 `top: 24px`
- [ ] 操作列宽度按弹窗内直出动作集合计算

### 7.2 已选独立页的基础表单页
- [ ] 已确认页面属于 `basic` 表单，而不是 `step / advanced`
- [ ] 业务页通过 `BasicCrudFormSpec` 接入
- [ ] 已使用 `PageHeaderWithBack` 承载页头，主 `Card title` 未重复页头文案
- [ ] `mode/id` 参数错误有首层可见错误态
- [ ] `readonly` 模式禁用提交且行为硬阻断
- [ ] 底部固定操作条只在可编辑模式展示
- [ ] 提交成功/失败反馈统一
- [ ] 标准 submit 校验失败时由 Recipe 自动滚动并聚焦首个错误字段
- [ ] 手动校验长表单时使用 `validateFieldsWithScroll`，未在页面内重复实现滚动逻辑
- [ ] 重置走统一 `resetAll`

### 7.2.1 Drawer / Modal 表单
- [ ] 容器与结构分别选型，轻量 Modal 仅有实际模式
- [ ] 右 Drawer 720px、仅桌面窗口不小于720；真实内容空间和 footer 已验证
- [ ] 未嵌套整页页头/Card 壳/固定工具条，常规 footer 无重复取消
- [ ] dirty/继续编辑、busy 同步锁、所属 session 退出与迟到事件已验证
- [ ] 校验零写、写失败保留输入、成功一次刷新、读取失败仅重读已验证
- [ ] API、权限、完整 payload、Form 外状态和原 reset/必要结果合同已保留

### 7.3 分步表单页
- [ ] 已确认页面属于 `step` 表单，而不是 `basic / advanced`
- [ ] 业务页通过 `StepFormSpec` 接入
- [ ] 步骤数量控制在 2-5 个自然阶段
- [ ] 步骤切换前校验与确认逻辑保持页面语义
- [ ] 完成态与返回动作保持可见

### 7.4 高级表单页（business override）
- [ ] 已确认页面不适合 `basic / step`，且确实命中动态字段或复杂联动条件
- [ ] 动态表单中的“上移/下移/删除/编号”复用 `SortActionGroup`
- [ ] 重置行为覆盖字段与复杂局部状态
- [ ] 跨区错误汇总与字段校验信息保持一致
- [ ] 未为单页特例新增无边界通用 recipe

### 7.5 一级自定义页（business override）
- [ ] 已确认页面不适合标准列表、基础表单或分步表单
- [ ] 页面通过 `CustomPageRecipe` 承载内容区标题，未散装手写同义 `Typography.Title`
- [ ] 标题默认来自 route title；仅在业务确有不同表达时传 `title` 覆盖
- [ ] 页面内容区未重复渲染面包屑
- [ ] 首个主 `Card title` 未重复页面主标题

## 8. 红线
1. 不要把重特例页硬塞进第一期标准 recipe。
2. 不要为临时页面差异新增无边界通用逃生口。
3. 不要让业务页继续重复实现状态区、固定操作条、基础导航规则。
4. 不要在 recipe 中隐式新增请求。
5. 不要把一次性 workaround 直接升级为长期平台规则。
