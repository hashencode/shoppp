# Shoppp 本地规则

本文件只记录 Shoppp Admin 在模板规范之外的补充规则。规范正文以 `development-rules.md`、`page-recipes.yaml`、`component-catalog.yaml` 及本目录其他与 `codex-admin-quick-start` 逐字一致的文件为准；本文件不复述它们。

## 1. 适用范围与优先级

- 模板文件保持与上游逐字一致，不在模板文件里写 Shoppp 内容。Shoppp 的补充、差异和例外只写在本文件，`business-map.yaml`、`shared-capability-sync.md`、`card-layout-adoption.md` 继续记录 Shoppp 自己的业务映射与采用记录。
- 本文件与模板规则冲突时，只有第 6 节明确列出的差异以本文件为准；其余一律以模板为准。新增差异必须写明原因和来源决定。
- 面向老板的文字使用第 7 节术语表；页面版式只能从第 8 节的七种中选一种。
- 本文件中的 `§` 编号指本文件章节；引用模板章节时写明文件名。
- 模板副本里指向 `../README.md`、`../api/README.md` 和其他后台仓库的链接，指的是 `codex-admin-quick-start` 仓库内的文件，Shoppp 不复制它们。需要时到模板仓库读取；Shoppp 的接口事实以 `apps/api` 与 `packages/contracts` 为准。

## 2. 国际化

- 延用 `I18nProvider`、`AdminUiProvider` 和 `shared/i18n/translations.ts`；应用拥有的按钮、表单名称、占位、加载、空态、错误和恢复文字必须通过 `t` 显示。使用带参数的完整消息，不拼接译文片段。
- 用户输入、资源名称、原因、承运商、运单号、URL、币种、IANA 时区和技术标识按原值显示，只能作为插值参数或独立数据字段，不能送入任意 `t(value)`。第三方主题包的作者文字不自动视为应用词条。
- 持久错误保存错误对象或本地消息描述，在渲染时按当前语言翻译；异步即时提示使用 `useCurrentTranslate`。切换语言不能重播旧 toast、重载业务数据、重置草稿/筛选/选择或触发保存；请求副作用只依赖业务输入，不依赖展示用翻译函数。
- API 错误通过现有归一化器保留已知 code、status 和必要 details，再有限映射为安全说明；本地前置条件与传输错误分开。未知错误不直接展示服务端自然语言。验证/迁移/预览结果在所属页面领域映射，保留诊断码与字段定位，不用全局 helper 解析句子。
- 已知枚举按所属领域翻译，未知值保留可辨识原值或“未知 + 技术码”，不能伪造成功。混合历史 label 不拆分猜测用户数据；新增结构化字段须说明新旧客户端/响应的兼容范围。
- 新词条必须有非空中文，源文/译文的插值占位符集合必须一致。生产字面量和显式动态目录由仓库根 `tools/check-admin-i18n.ts` 检查；新动态目录同步登记并运行 `bun test tools/check-admin-i18n.test.ts`。该测试已进入根 `bun test tools`，不另建重复门禁。未解析动态调用必须暴露为覆盖限制，不能用整包排除掩盖缺词；允许技术词同文，不执行“界面不能有英文”的检查。
- 语言与时区分开处理：标注 UTC 的值必须显式按 UTC 格式化；IAM 日期采用应用 locale、保持浏览器本地时区；ISO date-only 查询值不转换时区。金额精度和报表计算不因翻译改动。
- 依照 [测试标准](../testing-standards.md) 选择风险层级。共享语言/错误改动至少验证直接消费者、切换后状态与请求次数、失败恢复和原始数据保留；真实库 locale 与窄屏/时区结论使用真实 provider 的 Browser Mode。可复用 `rstest.i18n-browser.config.ts` 的 desktop/narrow 两组原生上下文，不把 jsdom 的 navigator 覆盖当作原生浏览器证据。

## 3. 表单输入必要性

本节是 Shoppp 表单新增、修改和专项排查的输入必要性原则；各应用继续使用自己的组件、权限和业务契约。

- 每个要求用户输入的字段都必须有具体用途：完成当前业务动作、供后续明确决策使用，或满足已定义的追溯要求。无法说明用途的字段不应必填；用途不明显时，在字段附近说明。
- 系统已经可靠掌握的操作人、时间、动作、对象、版本和变更内容自动记录；同一流程已经填写的信息应复用。普通保存不显示备注字段，也不能要求用户重述系统事实。
- 区分“用户必须输入”与“保存结果必须非空”。业务名称/标题可作为 SEO 标题的明确默认值，但默认值不得伪造用户动机、审批意见、法律内容或其他业务事实；界面应说明默认规则并允许修改。
- 普通草稿创建、草稿保存、校验和私有预览不因缺少手填备注而受阻。保留 `reason` 请求键的兼容性，省略或空白可归一为无备注；审计仍记录完整操作事实，不能用自动生成的“原因”冒充用户解释。
- 高风险动作的原因逐动作判断并保留现有必要要求，包括审批、发布、回滚、退款、库存调整、隐私处理和客户数据导出。危险确认解决“是否执行”，原因解决具体追溯用途，二者分别表达，不能相互替代。
- 必填/选填文案、可见标识、客户端校验、请求契约和服务端校验必须一致。选填字段有值时仍遵守既有长度、格式和脱敏规则；取消手填门槛不放宽保存数据约束、权限、版本冲突或发布条件。
- 名称生成 Slug 仅作为新建时可编辑的建议：仅转换能够可靠处理的英文名称，不臆造中文拼音，不覆盖已有或用户修改过的 Slug；无法生成时保留明确输入要求与错误反馈。
- 素材和其他已存在资源优先通过现有选择器检索、回填和选择，减少复制技术 ID。复用时保留所属业务域的读权限，不要求用户获得无关业务域权限。
- 采用 [GOV.UK Question pages](https://design-system.service.gov.uk/patterns/question-pages/) 中“只询问需要的信息、解释用途、复用已填信息”的原则；必填标识和页面组织继续遵守 Ant Design、`BasicCrudFormRecipe` 与本项目规范，不照搬无星号或一字段一页的布局。
- 不为本原则新造通用表单框架、页面级焦点或播报机制。按 [测试标准](../testing-standards.md) 验证真实提交边界；跨页面调整具名列出 consumers，覆盖界面、API、审计和必要的真实交互。

## 4. 提示与反馈

本节是 Admin 的 Alert、说明文字和操作反馈选型规则。它承接 2026-09-20 页面说明清理、角色列表权限说明清理、2026-09-30 收入报表表头帮助与仪表盘精简经验。必要信息应帮助操作者理解当前状态、作出决策或恢复操作；提示数量和 Alert 数量不作为完成指标。

表单保存、关闭与刷新结果优先遵循 `development-rules.md` §3.1 及既有领域结果 owner；本节不将普通 Drawer 的成功 Notification 改为 toast，也不叠加第二份成功反馈。

### Selection

| 场景                                                | 默认呈现                                                     | 边界                                                                 |
| --------------------------------------------------- | ------------------------------------------------------------ | -------------------------------------------------------------------- |
| 页面用途、常规功能介绍、内部实现机制                | 删除复述；确有查询价值的解释进入局部帮助或可展开详情         | 不用常驻 Alert 介绍页面、D1、幂等身份、审计机制或版本模型            |
| 字段格式、指标定义、选填默认值                      | 对应字段 help、表头 Tooltip 或控件附近简短文字               | 保留必要信息，遵从所属组件合同；不搬到页面顶部统一提示               |
| 普通加载                                            | 现有按钮 loading、Skeleton、Spin 或 recipe 加载态            | 不用 Alert；不额外重复相同任务的加载文案                             |
| 正常空态、搜索无结果、可选内容未配置                | 现有 Empty、列表空态或局部文字，配已有的添加、查询等适用入口 | 空态本身不是异常；不得伪造错误、恢复动作或必填要求                   |
| 常规查看模式或能力限制                              | 已禁用控件、状态标签和必要的局部原因说明                     | 禁用本身不一定解释原因；原因影响操作时展示一次，不默认生成只读 Alert |
| 复制、审核批准 / 拒绝等无专属结果合同的轻量完成结果 | `message`                                                    | 结果必须以实际成功为依据，不长期占据页面顶部；表单保存按 `development-rules.md` §3.1        |
| 字段校验错误                                        | Form.Item 错误关联和既有校验定位                             | 不把可定位的字段错误再复制成页面级 Alert 或 toast                    |
| 整页加载失败、无权访问或流程结果页                  | 现有 recipe / state gate 的 Result 或错误态                  | 保留页面上下文和适用的重试、返回或权限处理入口                       |
| 局部请求失败、版本冲突、引用失效、真实数据限制      | 决策处的 Alert 或既有局部错误态                              | 说明实际影响并提供已有恢复入口；不能只用短暂 toast 隐藏持续故障      |
| 异步导出、构建、发布进度和可继续的结果              | 现有持久状态区域；需要强调时可用 Alert                       | 等待、失败、下载或后续动作信息持续可见，不能只剩 toast               |
| 删除、退款、敏感数据导出、权限变更等后果确认        | 现有 Modal / Popconfirm，按具体动作说明后果                  | 确认本身不要求再嵌一个 Alert；真实风险需要强调时可保留局部 warning   |

### Alert Admission and Severity

- 新增或保留 Alert 前，必须能指出具体触发条件、当前业务影响、为何需要持续强调，以及解决、失效或清除条件。无需恢复动作的真实持续状态，应说明它承载的状态或后续入口。
- 普通成功空态、正常加载、页面用途、技术机制和常规只读状态不能仅因“需要显示文字”而使用 Alert；按上表选择已有组件。
- `error` 表达已经发生的失败、无效输入或缺失依赖；`warning` 表达实际冲突、风险、受限结果或需谨慎继续的后果。不能用黄色警告包装“系统有审计、保证幂等”等机制说明。
- `info` / `success` 也必须满足持续展示的理由，例如正在等待发布、可下载的导出结果或本页仍需确认的访问撤销状态；它们不是普通说明文字的通用容器。
- 不能用正常空态或数值 0 替代请求失败，也不能把“来源已保存 / 已批准 / 已入队”写成“顾客已看到 / 已上线 / 已执行完成”。以当前业务返回和可验证证据为准。

### Placement and Lifecycle

- 同一事实在最接近操作或决策的位置完整说明一次。状态标签、字段 help、确认文案和 Alert 不得反复解释同一限制；不同事实即使同时出现也必须保留其独立含义。
- 多个条件产生同一种禁用结果时，在所属控件或分区合并说明当前适用原因。不能为了减少提示丢失权限限制、最后一个受保护管理员、未保存修改等重要原因。
- 无专属结果合同的轻量结果由 `message` 承载并按库默认生命周期结束；持久失败提示在相应操作成功、有效重试结果或相关上下文替换后更新或清除。不能在尚未证实恢复时隐藏持续故障。
- 持久提示绑定实际对象、操作或查询范围；上下文变化后不能沿用上一对象的成功、失败或进度。未解决冲突和风险不自动定时消失，关闭提示不等于恢复成功。
- toast 与持久状态可以分别承担即时结果和后续动作，但不能复制同一段信息；已有可见结果足够时不再补第二个反馈渠道。
- 文案用业务语言说明“发生了什么、影响什么、下一步是什么”，只写当前决策需要的部分。技术 ID、诊断码、digest、供应商机制和追溯细节进入所属可展开详情；恢复确需的识别信息保留在局部。

### Preservation and Review

- 清理提示时必须保留真实请求失败与 partial 状态、版本冲突和草稿保护、缺失引用与修复入口、发布验证失败与恢复、数据限制以及金融、隐私和权限操作的具体后果。
- 常规只读说明可以降级或合并；权限保护逻辑、风险确认及必要后果说明不得删除或弱化，也不得改变触发条件。提示清理不改变权限、校验、请求、载荷、确认、幂等、审计或恢复逻辑。
- 沿用 Ant Design 与共享 primitives 的角色、焦点和反馈合同。应用仍负责必要可见文字、标签、错误关联和恢复入口；不补页面级 announcer、重复 live region 或全局焦点体系。
- 文案与持久状态遵守 §2；切换语言不重播旧 toast、不触发业务请求，也不清空编辑状态。
- 评审记录每个受影响提示的触发条件、处理方式（保留 / 删除 / 降级 / 合并 / 移位 / 调整生命周期）、保留理由和可观察验收。既测正常状态不过度强调，也测异常、限制和高风险入口仍可发现；验证等级只按 `docs/testing-standards.md` 选择。

## 5. 单列与双列布局

本节是 Admin 单列、单卡片双列与局部字段并排的选型规则，承接 2026-10-11 角色权限树与导航树的设计决定。按信息关系、操作方式和容器宽度选布局，保持 templates 的页头、Card、间距、主题与整页操作合同。

先按 `development-rules.md` §3.1 选择容器。本节的 Card、`compact/wide`、整页动作与宽屏分栏规则适用于已选独立页及自定义工作区；右 Drawer 固定 720px，不嵌套整页 recipe，内容按 `drawer-form-layout-rules.md` 布置。角色列表的维护入口继续使用 Drawer，资料与权限树上下排列；兼容独立 URL 可使用下述宽屏布局。

### Selection

| 布局                             | 适用条件                                                                                                     | 项目例子                                   | 边界                                                                     |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------ | ------------------------------------------------------------------------ |
| 单列                             | 用户沿明确顺序连续填写；字段有前后依赖；长文本或校验说明需要稳定阅读宽度                                     | 联系信息、店铺资料、政策正文、普通编辑表单 | 默认 `compact` 800px；字段多时先按语义分组，不自动变成两列               |
| 单卡片双列：基础资料＋复杂操作区 | 两区属于同一对象与任务，基础资料较少，权限树、动态列表等是主要操作区；并排可同时保持对象上下文与操作内容可见 | 角色基本资料＋权限树                       | 资料区窄、操作区宽；两区共同生效，不把左侧字段选择解释为右侧内容切换     |
| 单卡片双列：结构选择＋详情编辑   | 左侧树或列表的选择决定右侧当前编辑或查看对象，需要在修改时持续看见结构                                       | 导航树＋选中菜单项表单                     | 右侧有明确当前对象；节点切换沿用既有草稿与未保存修改合同，不改变保存粒度 |
| 局部字段并排                     | 两个短字段共同表达一个完整概念，顺序明确且窄屏可自然换行                                                     | 最小／最大值、起止时间、宽／高             | 只作用于该字段组；不据此将整个表单改为多列，不将无关字段按长度配对       |

普通编辑字段组默认纵向单列，控件填满所属内容列；不能因字段短、数量多或页面宽而将无直接对应关系的字段平分两列。空间不足、长文本无法获得合适阅读宽度、两区需要按严格步骤完成，或并排会使填写顺序不明确时，采用单列。只读页与编辑页尽量使用同一结构；只读本身不决定列数。搜索＋按钮、色块＋HEX 等关联组合、图片结果网格和有明确选择关系的工作区分栏不因此拆散。

### Single Card and Section Boundaries

- 直接联动、共享查询或选择上下文的两区，可以使用一张外层 Card；同对象、同任务或共享保存按钮本身不足以合并，边界按 `page-guardrail-recipes.md` §2.1 判断。区内用标题、间距和一条分割线分隔，不嵌套装饰性子 Card，也不在每区重复整页标题。
- 各自独立保存、加载、发布或恢复的模块保留独立区域，不为了压缩空间合并状态与动作边界。视觉合并不改变 API、权限、确认、版本、审计或错误恢复合同。
- 内部轻分组使用普通标题、留白及必要的主题分割线，不使用标题压住边框的外观。可以保留原生 fieldset／legend 语义，但不能保留断边装饰；已有外层 Form.Item 标签时不得再重复可见分组标题。
- 普通表单的查看与编辑复用相同字段、顺序、分区、控件类型和内容宽度；进入 readonly 或失去写权限只改变可编辑状态及可用动作，不因此换成 `Descriptions` 或另一套文本布局。原表单内的只读系统字段也优先保留 Form.Item／控件样式；账号已保存资料沿用只读输入框。
- `Descriptions` 仅用于独立的只读摘要，如冲突核对、版本审阅、列表摘要或聚合事实，且同一业务组至少有三项独立只读键值。三项是必要条件，不是替换现有表单的充分理由。标题、重复信息、动作与可编辑字段不计数，不为凑数拆分字段；三项门槛不等于三列，此类摘要默认单列、小号，长标识、摘要与地址允许换行。一至两项的附加信息使用简洁文本、状态标签或现有只读表单项；不加入编辑 name、payload 或 dirty。独立页沿用原 Card 与相邻表单的内容宽度／对齐偏好，Drawer 使用轻分组，不为摘要新增装饰性 Card。内容编辑器的“状态与发布”只有两项，继续使用同列宽单列只读表单；引用追溯保留原折叠，发布／归档留在该 Card 标题行动作区，普通保存／重置仍在原 footer。保留所有独立业务权限和确认。
- 分栏内各区的字段仍默认单列。少量基础资料放在窄资料区，避免每个短字段占据整张卡片的宽度；较长描述在所属资料区正常换行，不跨越另一任务区。
- 角色兼容独立页在宽度允许时采用左侧基本资料、右侧权限树；导航页采用左侧结构、右侧选中项表单。两者沿用分割线、间距和主题样式，不强行共用交互状态模型。
- 同一 Card 内的工作区分割线须接到外边框或相邻分区边界（如头部底线、横跨工作区的底部操作区），不能被外层 padding／列 gap 截短。外层 Card body 使用 `styles.body.padding: 0`，由各分区承担内边距；局部字段组内部的短分割线不受此要求约束。具体实现见 `page-guardrail-recipes.md` §2.1。
- 操作区有明确分区标题，必要提示遵循 §4；不以双列为由新增摘要、指标卡片、常驻 Alert 或无关功能填充留白。

### Width and Adaptation

- 外层 Card 保持页面全宽，内容宽度限制作用于 Card body 或内部内容容器。列数、内容宽度和 recipe 类型分别判断：采用 `wide` 不等于必须双列，采用双列不等于升级为高级／分步表单。
- 已命中上述双列条件的内容可显式使用 `wide` 1200px；普通单列继续使用 `compact` 800px。自定义容器沿用 `FORM_CONTENT_ALIGN_CLASS_NAME`／`FORM_CARD_BODY_WIDTH_CLASS_NAME`，保留用户的左／中／右对齐偏好。
- 资料／结构区建议为 280–360px，主要操作区使用剩余宽度并优先保障约 480px 的可用宽度；不默认各占 50%。这些值是布局预算，不是字段级固定宽度，须结合真实标签、节点名称和校验信息调整。
- 以卡片内容容器的实际可用宽度判断能否分栏，不只看浏览器宽度。建议从约 960px 的容器宽度开始验证双列；不足以满足两区预算时上下堆叠，不能挤压控件或制造整页横向滚动。
- 上下堆叠后，竖分割线改为横分割线，DOM 与视觉顺序一致；角色资料在权限树之前，导航结构在当前项表单之前。切换布局保留输入、选中项、树勾选／半选、搜索与展开状态。
- 优先沿用现有 Card、Grid／Flex、Divider 和主题 token；不为分栏默认增加固定高度、左右独立滚动容器、页面级焦点或播报机制。两区内容高度可以不同。

### Actions and Readonly

- 共享一次提交的对象只使用一组整页保存／重置动作，不在左右两区分别放保存；必须保留既有整页校验和首个错误定位合同。
- 普通角色仅在现有权限合同允许编辑时开放资料和权限勾选；父节点全选只作用于当前会话可授予的子权限，提交真实叶子权限 ID，不把分组 ID 变成权限，也不推导查看／编辑之间的授权关系。
- 受保护 Admin 保持全部权限及资料只读，不显示保存、重置或归档动作；有权查看时仍可搜索、展开／收起。布局变化不得放宽受保护、自身角色、超出可授予范围等现有编辑限制。
- 树、输入框和选择器的标准键盘与可访问性行为由 Ant Design 和共享 primitives 承担；应用保留可见分区标题、字段标签、图标动作名称及必要原因，不重复实现组件库协议。
- 结构选择＋详情编辑场景的新增、删除、排序、层级调整和拖拽集中在结构区；节点操作随 hover、选中或键盘聚焦显示，触屏可通过选中访问。拖拽必须有菜单或按钮替代入口，不能突破领域层级限制。
- 同一工作区切换对象的 Tabs 放在 Card 头部时，必须使用原生 `Card.tabList`、`activeTabKey`、`onTabChange`；按需使用 `tabBarExtraContent`／`tabProps`。没有独立标题时省略 `title`，由 Card 管理头部高度、Tabs 底线与指示条；禁止在 body 内用 `.ant-card-head` 或手绘外壳模拟头部，也不单独移除 Tabs 底线拼接边框。切换保留各对象的完整草稿及界面状态，非当前内容和固定工具条不可见。
- 展开／收起使用带 Tooltip 和可访问名称的图标按钮，优先表达展开方向；树工具统一采用 Lucide `UnfoldVertical`／`FoldVertical`（16px），不以加减号表达批量展开／收起。保留 Ant Design Tree 自身的节点开关样式。
- 发布、归档等动作需要的原因放在对应确认弹窗，在确认时校验，不常驻挤占编辑区；普通保存不显示备注。请求失败保留原因及具体错误，请求中阻止重复提交及关闭。
- Admin 的只读状态与限制说明在权限区呈现一次，使用简洁业务语言，不以内部权限目录的实现细节解释限制。

### Review

- 说明所选布局、两区关系、动作粒度及宽度预算；单纯“字段短／看起来空”不足以通过分栏选型。
- 实际页面实施按 `docs/testing-standards.md` 选择验证等级；在目标页核对宽容器分栏、窄容器堆叠、状态保留、只读限制与可达校验信息，不要求复制组件库可访问性测试。
- 示意图只表达布局和交互方向，不证明真实权限、请求、响应式或键盘行为已经实现。

## 6. 与模板条款的本地差异

以下条款以本文件为准，其余模板条款照常执行。

| 模板条款 | Shoppp 做法 | 原因 |
| --- | --- | --- |
| 后台布局与断点验收 | 管理后台以电脑浏览器为设计与验收基准，覆盖常见桌面窗口宽度。默认沿用组件已有的自适应行为，无需单独设计手机布局、交互或安排手机截图验收。店主可在桌面装修编辑器内切换设备，检查顾客看到的店面效果；顾客店面继续验证手机体验。 | 管理员主要在电脑上工作，用户于 2026-12-03 确认 |
| `development-rules.md` 第 3 节：行内危险操作用 `ListRowActions.confirm` 或 `Popconfirm` | 普通行危险操作同模板；员工权限、主题发布等需要重新验证身份、操作编号、冲突恢复或不可撤销的流程，保留现有安全 Modal，不降级为行确认 | 安全与发布合同 |
| `development-rules.md` 第 3 节：标准列表筛选字段 | 开始和结束日期默认拆成两个 `date` 字段；只有业务要求两个值成对填写、共同提交为一个区间时才用 `date-range` | 既有列表行为 |
| `development-rules.md` 第 3.1 节：普通 Drawer 成功提示 footer 仅“确定” | 按钮文字使用当前语言 | 第 2 节国际化 |
| `development-rules.md` 第 3.1 节 | 继续使用 `I18nProvider`、`useCurrentTranslate` 和本地 `ApiError` 映射。持久错误按当前语言渲染；切换语言不重挂载表单实例、不重读数据、不清理草稿。员工权限的重新验证、操作编号、只显示一次的凭据、版本冲突和发布结果保持原合同 | 第 2 节国际化与安全合同 |
| `development-rules.md` 第 4 节：Drawer 表单 | Drawer 内普通字段组使用平级标题、留白和必要的组间细分割线，不为颜色、尺寸等同级模块套装饰性 Card；共用说明只出现一次 | 2026-10 表单统一决定 |
| `development-rules.md` 第 4 节：信息展示 | 同一信息只在最接近操作或决策的位置展示一次。筛选控件已表达币种、时区、日期等条件时，不再加同义的“报表口径”卡片或摘要；指标定义放在指标旁的问号 Tooltip 中 | 2026-09-03 仪表盘反馈 |

## 7. 商家术语表

菜单分组、入口名称及逐页版式见[业务映射](business-map.yaml)。同一菜单入口的菜单名、路由标题、可见面包屑末段和页头共用一个翻译键，切换中英文后各自保持一致。详情和表单可以用实际订单号、对象名称或“新建商品”等操作作为页头，面包屑中的父入口沿用菜单名。

| 不再使用 | 改为 |
| --- | --- |
| 标识、标识（slug） | 网址后缀。新建时按第 3 节根据名称建议，可修改 |
| 分类标识、分类标识（逗号分隔输入） | 标签。使用标签选择器 |
| 已启用的配送方式 ID | 可用配送方式（显示名称） |
| 体验草稿 | 装修方案 |
| 已批准的主题包、平台契约、配置结构 | 主题（只显示名称和版本） |
| 已发布数据、关联已发布资源 | 不出现（系统自动处理） |
| 构建正式预览、打开已认证预览、已认证预览、批准已保存的装修 | 发布 |
| 备注（选填） | 普通保存省略备注。已有追溯要求的动作在确认时收集原因，同一次发布中的批准和发布复用用户填写的理由（见第 3 节） |
| Shoppp Operations | 展示已保存的店铺名称。未填写或无权读取时使用通用的“店铺后台” |
| 商业仪表盘 | 首页 |
| 发货与履约 | 发货 |
| 商品目录 | 商品 |
| 商品集合 | 商品系列 |
| 评价审核 | 评价 |
| 订单收入报表 | 收入报表 |
| 店面主题 | 店铺装修 |
| 商业设置 | 经营设置 |
| 店铺身份 | 店铺资料 |
| 联系方式设置 | 联系信息 |
| 配送设置 | 配送 |
| 用户与邀请 | 员工 |
| 角色与权限 | 角色权限 |
| 审计记录、审计日志 | 操作记录 |
| 自动任务恢复、自动化恢复 | 任务恢复 |
| 导航 | 导航菜单 |

页面审计对中文译文逐句检查禁用词：`ID`、`契约`、`快照`、`候选`、`绑定`、`实例`；另检查整条译文与上表旧名称相同的情况。

后台的 `qa:conformance` 和 `lint` 默认对页面规范违规返回失败。不能静态确定的页面标题须在[中英文桌面标题用例](../../e2e/page-title-cases.ts)中登记实际入口和预期标题，由[浏览器测试](../../e2e/page-titles.spec.ts)逐项验证。新增未覆盖的标题仍会阻止检查通过。

表中的入口改名针对相应业务对象。例如订单页仍可显示“履约状态”，员工表单仍使用“角色”字段。真实订单号、运单号保留原值。恢复操作确需的技术编号或诊断码放在可展开的详情里，按第 4 节说明恢复动作。

## 8. 页面版式

每个商家业务页面选一种主版式。列表中的编辑抽屉单独按 P2 验收，独立编辑地址按 P3 验收。登录、找回密码、重置密码和邀请激活按 2026-12-02 用户决定沿用原居中卡片式认证页，不采用 B6 的 360px 单列模板。下表路径属于固定模板的对照环境。

新建页面和改造旧页时，从商家的实际入口逐个判断新建、编辑、查看、审核等动作。根据动作所需空间、需要保留的列表上下文和完成后的去处，按 `development-rules.md` §3.1 选择或复用容器。例如，编排政策长正文使用独立页，从列表核对某一版本使用抽屉，批准前在抽屉内确认。迁移入口时核对已有直链仍能打开原记录或版本，返回时能继续原任务。

容器判断与标签页行为分两步进行：

- 选择独立页时，写明需要独立访问的业务用途或持续工作空间。例如，订单需要一起核对商品、收款、履约和动态；商品需要维护图片、规格与价格；文章需要连续写作及预览。已有详情 URL、字段数量、多个分组或权限树本身都不足以决定使用独立页。保留旧直链的兼容页，也不要求列表继续跳转到它。
- 列表内普通单对象查看和维护使用 720px Drawer。同一动作的名称链接、操作列及其他快捷入口使用同一容器；员工姓名、角色名称和各自的“查看”均打开所属列表内的抽屉。新建、查看、编辑可以因任务不同选用不同容器，例如系列查看用抽屉，成员编排使用独立页。
- 轻量单目标操作保留局部 Modal，例如库存调整、评价审核和任务重试。已有的库存历史弹窗用于临时查阅指定规格和仓库的记录，不另造历史页面；审核、退款、隐私处理及权限变更继续保留各自的确认和恢复合同。
- 独立表单从普通列表打开时沿用安全新标签页；关闭或返回后继续原列表。订单与发货沿用同标签页进入订单详情、按来源返回的既有处理流程；从开店指南进入商品、从商品进入系列的连续任务也沿用既有来源与返回合同。这些例外不推广到普通员工、角色或系列查看。
- 验收逐项记录真实触发入口、容器、标签页行为、选择理由和完成后的去处。抽屉及弹窗关闭后核对原筛选、分页和记录；新标签页核对来源列表仍在、返回不生成第二个列表；兼容直链核对原对象、版本及权限。保存后的父内容刷新沿用既有唯一 owner，避免重复刷新。不增加通用容器配置、全局导航拦截或第二套详情状态。

| 版式 | 实现 | 对照的模板示例页 |
| --- | --- | --- |
| P1 标准列表 | `StandardListPageRecipe` | `/template/list/table` |
| P2 抽屉表单 | `CrudFormDrawerRecipe`（720px） | `/template/form/overlay` |
| P3 独立表单页 | `BasicCrudFormRecipe`；多卡片时对照高级表单 | `/template/list/table/form`、`/template/form/advanced-form` |
| P4 设置页 | `SettingsFormLayout` 从路由取标题。页面持有表单并复用 `FormSubmitToolbar`，保存后留在原页 | `/template/list/table/form`（卡片与操作区） |
| P5 详情页 | 只读表单或详情模板 | `/template/profile/basic` |
| P6 仪表盘 | 指标卡 + 图表卡 | `/template/dashboard/analysis` |
| P7 工作区 | 导航和主题库使用 `CustomPageRecipe`，全屏编辑器使用独立外壳，按第 9 节登记 | 无对应的整页模板 |

- 商品表单使用单列，依次排列基本信息、商品图片、规格与价格、销售设置（状态、商品系列、标签）和搜索引擎展示。其他普通表单按语义分组纵向排列。角色独立页的权限树、导航工作区的结构树按第 5 节处理宽窄布局。
- 设置页（P4）：一项设置一页，标题与菜单名一致；页头不放说明副标题和额外链接；保存、重置放在模板的底部操作区，不与提示文字重叠；没有数据时显示可直接填写的空表单，不显示“尚未保存”之类的状态行。
- 表单按模板留出组标题、字段和操作区之间的间距，字段标签紧邻对应控件。含重复条目时，行内编辑、移动和删除跟随所属条目，整组添加操作放在组边界。验收这类表单时，在支持的窗口宽度填入两条可区分的记录，从实际入口操作其中一条，核对长标签换行后仍能辨认按钮归属，字段和按钮均可用。

## 9. 自定义页例外清单

下列页面已登记。例外按文件匹配，专用 CSS 也须列出路径。迁移入口或移动文件时同步更新本表。新增例外须说明该任务为何需要工作区。

| 页面 | 文件（相对 `apps/admin`） | 原因 |
| --- | --- | --- |
| 开店指南 | `src/pages/home/welcome-page.tsx` | 从首页的问题计数进入，按开店步骤展开检查结果、原因与对应处理入口 |
| 导航菜单编辑 | `src/pages/storefront/navigation-page.tsx`、`src/pages/storefront/navigation-page.css` | 左侧菜单结构、右侧选中项表单，属于第 5 节“结构选择＋详情编辑” |
| 店铺装修（主题库） | `src/pages/storefront/themes-page.tsx` | 当前主题卡片和装修方案列表共同构成装修入口 |
| 店铺装修编辑器 | `src/pages/storefront/theme-editor/visual-editor-page.tsx`、`src/pages/storefront/theme-editor/workspace.css` | 桌面并排显示工具与画布，选中区块后在同一左栏编辑设置。全宽路由 `/storefront/editor/:draftId` 独立于后台外壳，使用专用布局样式 |

## 10. 固定模板的共享代码差异

A3 以 `codex-admin-quick-start@f2a9698` 的已提交内容为准。下表列出同名但内容不同的共享文件，测试与其保护的本地行为列在一起。来源文件的 SHA-256 见 [模板清单](../../../../tools/admin-template-manifest.json)。

| 相对 `src/shared/` 的文件 | 保留原因 |
| --- | --- |
| `components/draggable-table.tsx` | 拖拽手柄按当前语言命名；同步父组件的新数据，并保留连续拖拽顺序，符合本仓 React Hooks 检查。 |
| `components/file-picker.browser.test.tsx`、`components/file-picker.test.tsx`、`components/file-picker.tsx` | 原始文件选择与出错后即时切换语言 |
| `components/file-preview-pdf-compat.browser.test.tsx`、`components/file-preview-pdf-content.tsx`、`components/file-preview-pdf-load-error.test.tsx`、`components/file-preview-video-load-error.test.tsx`、`components/file-preview.browser.test.tsx`、`components/file-preview.test.tsx`、`components/file-preview.tsx` | 本地反馈上下文、中英文媒体提示与 PDF 框架的文件标题 |
| `components/form-page-header.tsx`、`components/form-submit-toolbar.tsx`、`components/list-search-settings-dropdown.tsx`、`components/list-toolbar-actions.tsx`、`components/route-error-boundary.tsx` | 后台语言、按钮与无障碍名称；搜索设置可承载已注册的次要筛选项 |
| `components/list-excel-actions.tsx` | 导入导出及上传触发器使用当前语言 |
| `components/permission-guard.tsx` | 服务端会话权限及本地禁止访问页 |
| `components/query-state-block.tsx` | 按中英文恢复动作区分主次按钮 |
| `components/remote-search-select.test.tsx`、`components/remote-search-select.tsx` | 受控空值、未受控选中项与中英文反馈 |
| `components/sort-action-group.tsx` | 业务提供无障碍名称、禁用状态及移除确认 |
| `components/upload-file-validation.ts` | 保留通配符及移动端无 MIME 图片选择 |
| `components/upload-form-item.browser.test.tsx`、`components/upload-form-item.test.tsx`、`components/upload-form-item.tsx` | 上传和替换失败时保留原字段值；错误、文件名和操作名称跟随后台语言 |
| `components/upload-presentation.tsx` | 后台语言及卡片图标的业务动作名称 |
| `components/video-player.test.tsx`、`components/video-player.tsx` | 视频的语言切换和播放位置 |
| `hooks/use-standard-pagination.test.ts`、`hooks/use-standard-pagination.ts` | 分页选项本地化及 API 分页上限 |
| `layout/app-shell.test.tsx`、`layout/app-shell.tsx` | 店铺导航、服务端权限、账户及开店指南 |
| `template-kit/form/form-validation-scroll.test.ts`、`template-kit/form/form-validation-scroll.ts` | 区分表单校验与其他请求异常，保留原始拒绝值 |
| `template-kit/form/index.ts` | 导出业务日期先后顺序校验 |
| `template-kit/form/template-form-state-gate.test.tsx`、`template-kit/form/template-form-state-gate.tsx` | 本地会话权限、错误码和国际化 |
| `template-kit/hooks/use-crud-form-navigation.ts` | 只读列表允许无表单路由 |
| `template-kit/hooks/use-form-mode-access.test.ts`、`template-kit/hooks/use-form-mode-access.ts` | 使用实际业务的表单读写键与授权集合 |
| `template-kit/list/modal-list-rules.ts`、`template-kit/list/standard-list-pagination.ts` | 分页选项与后台语言一致 |
| `template-kit/list/template-list-content.test.tsx`、`template-kit/list/template-list-content.tsx`、`template-kit/list/template-list-filter-form.test.tsx`、`template-kit/list/template-list-filter-form.tsx` | 列表状态、筛选、重试与远程选择的本地化 |
| `template-kit/list/use-template-list-controller.loop.test.tsx`、`template-kit/recipes/modal-list-page-recipe.test.tsx` | 使用本地 App 反馈上下文 |
| `template-kit/list/use-template-list-controller.test.tsx`、`template-kit/list/use-template-list-controller.ts` | 同查询刷新失败保留旧行，查询变化清除旧行 |
| `template-kit/recipes/crud-form-drawer-recipe.browser.test.tsx`、`template-kit/recipes/crud-form-drawer-recipe.test.tsx`、`template-kit/recipes/crud-form-drawer-recipe.tsx` | 抽屉内保留业务草稿，按当前语言显示 ApiError、操作确认与业务提交按钮 |
| `template-kit/recipes/crud-form-save-refresh-regression.test.tsx` | 跨组件保存与重新读取，按本机会话、错误及结果反馈验收 |
| `template-kit/recipes/custom-page-recipe.test.tsx` | 不同页面状态下共享标题唯一 |
| `template-kit/recipes/modal-list-page-recipe.tsx`、`template-kit/recipes/standard-list-page-recipe.test.tsx`、`template-kit/recipes/standard-list-page-recipe.tsx` | 业务筛选、内嵌工具、权限、分页及本地化读取错误；员工双列表与操作记录的游标分页共用标准卡片、筛选区和标题 |
| `template-kit/specs/crud-form-drawer-spec.ts` | 保留后端结构化 ApiError 与“发送邀请”等业务提交按钮文字 |
| `template-kit/specs/standard-list-page-spec.ts` | 已应用筛选、搜索设置内的次要筛选项、按当前语言格式化错误、只读列表与自定义表单导航 |
| `types/roles.ts` | 后台角色由共享业务合同提供 |
| `utils/download.test.ts` | 验证真实 Axios 错误映射及业务错误边界 |

Shoppp 独有的共享代码如下（相对 `src/shared/`）：

- `components/form-page-header.browser.test.tsx`：验证表单页头的返回按钮可用键盘操作。
- `content/content-link-target-select.tsx`、`content/content-link-target-select.test.tsx`、`content/content-media-select.test.tsx`、`content/content-media-select.tsx`、`content/structured-content-editor.test.tsx`、`content/structured-content-editor.tsx`、`content/suggest-english-slug.ts`：可排序的正文内容块、按名称选择链接目标和图片，以及英文网址后缀。
- `contexts/i18n-context.test.tsx`、`contexts/i18n-context.tsx`：后台语言、持久化和语言切换。
- `hooks/use-form-dialog.ts`：业务抽屉表单的状态。
- `i18n/api-error.test.ts`、`i18n/api-error.ts`、`i18n/format-currency.ts`、`i18n/translations.ts`：中英文词条、错误映射和币种格式。
- `layout/app-shell.browser.test.tsx`：店铺后台导航的真实浏览器回归。
- `navigation/setup-guide-return.test.tsx`、`navigation/setup-guide-return.tsx`：从开店指南打开任务后，返回独立指南。
- `template-kit/dashboard/analysis-ui.tsx`：业务仪表盘的图表和指标展示。
- `template-kit/form/date-order-rule.ts`：表单日期先后校验。
- `utils/date-order.test.ts`、`utils/date-order.ts`、`utils/time-zones.test.ts`、`utils/time-zones.ts`：日期顺序和店铺时区。

示例页以固定提交的独立模板开发服务作为可操作对照。Shoppp 的商家后台只挂载业务路由。本仓示例与上游的差异如下（相对 `src/pages/templates/`）。

| 示例文件 | Shoppp 适配 |
| --- | --- |
| `form/api.ts`、`list/api.ts` | 请求使用本仓客户端的 `/api` 基址，避免重复路径。 |
| `form/basic-form-page.tsx`、`form/overlay-form-page.tsx` | 从会话读取实际商品读写权限。 |
| `form/step-form-page.tsx` | 显式导入本仓 Rstest 使用的 React。 |
| `form/basic-form-page.test.tsx`、`form/overlay-form-page.test.tsx`、`list/table-query-page.test.tsx`、`list/table-query-page.browser.test.tsx` | 使用本仓会话权限、组件测试环境及本地反馈约定。 |
| `form/advanced-form-page.test.tsx`、`form/step-form-page.test.tsx` | 本地独有回归，分别覆盖示例成对的有效日期与分步表单的错误恢复。 |
