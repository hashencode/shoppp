# 衍生项目能力采用审计

本文档定义 `codex-admin-quick-start` 新能力如何传播到新建和既有衍生管理后台。审计只形成可复现结论，不授权修改、提交或推送任何衍生仓库。

仓库地址、文件路径和缺失资料的处理见 [跨仓资料读取](shared-capability-sync.md#跨仓资料读取)。下方历史汇总仅在复核对应采用批次时读取，不要求日常开发准备全部下游仓库；历史结果仍按表内提交核对。

## 1. 两类项目

### 1.1 新建衍生项目

实例化时记录实际采用的 quick-start 不可变 commit SHA。若该 SHA 已包含目标能力，则不再执行历史 old→new 增量审计；仍需按 `scaffold-instantiation-checklist.md` 完成本项目 adapter、权限、接口和验证。

### 1.2 既有衍生项目

仅审计其已采用的旧 quick-start revision 到待采用新 revision 之间的能力差量。不得以 quick-start 当前工作树、分支名或“最新代码”代替不可变 revision。

## 2. 启动硬门禁

正式审计前必须同时满足：

1. `oldQuickStartRef` 与 `newQuickStartRef` 都能解析为 commit SHA，且 old 是新 revision 的可比较历史边界。
2. new revision 的构建与对应能力验证已经通过。
3. `git diff old..new` 只包含本轮批准的能力差量；若实施前已有 WIP 被带入 new commit，停止审计。
4. 目标仓库身份可验证，并能解析 `targetRef`；来源不明的相似目录不进入矩阵。
5. 记录目标仓审计前 `git status --short`。只有 dirty 文件与目标能力可能修改的文件重叠时，才保存冲突证据并停止该能力结论；不重叠的 WIP 不要求先固化，也不得阻塞其他能力审计。

既有能力审计批次的 quick-start 基线为 `5b732ffd17fac02cd10088ba0a1b5ff456e819a7`；2026-10-14统一表单实施的起始版本单列于文末。实施开始时已存在的文档 WIP patch SHA-256 为 `3199299f0c52fab30ba5485e592220f092de087b01eb17dc6ded7b31df6022e5`；冻结新 revision 前必须证明这些既有差量没有被本轮 commit 意外吸收。

### 2.1 Dirty overlap 判定

- 先从 capability delta、目标 consumer 闭包和计划中的显式文件清单形成“可能修改路径集合”，再与目标仓 dirty 路径求交集；不得因为仓库整体 dirty 就要求先固化全部 WIP。
- 交集为空时，审计 committed `targetRef`，忽略工作树差量，并在 `dirtyState` 记录“unrelated WIP excluded”；后续实施只暂存和提交能力计划拥有的显式路径。
- 交集非空时，只阻断与交集相关的 capability；同仓其他不重叠能力仍可继续审计。不得读取重叠 WIP 来推断未来消费者或采用状态。
- 非管理后台目录中的产品、API、storefront 或文档 WIP，只要不进入目标 consumer 闭包和可能修改路径集合，就不构成管理后台能力采用的阻塞条件。

## 3. 审计记录字段

每个“目标项目 × capability”至少记录以下字段：

| Field | Required content |
| --- | --- |
| `projectIdentity` | 仓库绝对路径、remote identity（可用时）和项目名称；三者冲突则停止 |
| `oldQuickStartRef` | 该项目上次采用或可信映射的 quick-start commit SHA；未知时填 `unknown`，不得推断 |
| `newQuickStartRef` | 本次审计的 quick-start commit SHA |
| `targetRef` | 审计时目标仓 commit SHA；另记 branch 仅作上下文 |
| `dirtyState` | 审计前后 `git status --short` 摘要、dirty 路径和 overlap 判断 |
| `capabilityId` | `shared-capability-sync.md` 中稳定 ID |
| `deltaEvidence` | old→new 中属于该能力的代码、测试和规则路径 |
| `consumer` | 目标仓真实 import/reference、recipe 或页面消费者；没有则明确 `none` |
| `adapterAndExclusions` | 目标项目必须保留的 endpoint、payload、权限、路由、品牌与领域状态机边界 |
| `evidenceLevel` | `implementation-tested`、`implementation-untested`、`plan-only` 或 `none`；只按目标仓证据填写 |
| `result` | 采用结果枚举，见下节 |
| `riskAndNextStep` | 风险、阻塞、建议验证等级及是否需要独立计划 |

不得用来源仓的测试把目标仓 `evidenceLevel` 提升为 `implementation-tested`。

## 4. 结果枚举

- `already-equivalent`：目标仓已经拥有等价合同和目标侧验证；记录差异后无需修改。
- `adopt-via-separate-plan`：存在消费者且有明确增量价值，需要在目标仓另建实施计划。
- `not-applicable`：无真实消费者，或能力适用条件不成立；保留证据，不创建占位抽象。通用上传基础能力按第 6 节用户已确认的预先采用范围执行，组件就绪与业务采用分别登记。
- `blocked-dirty-overlap`：目标 dirty 文件与能力落点重叠，无法在不覆盖用户工作时形成可靠结论。
- `blocked-identity-or-ref`：项目身份、old/new quick-start ref 或 target ref 不可验证。
- `candidate-only`：能力仍位于“未准入候选经验”，只记录适用性，不进入采用实施。
- `retired-project`：项目已明确删除或退出维护，不再属于衍生项目清单；保留历史记录，但不进入后续审计、计划或实施。

`already-equivalent` 必须有目标侧实现和验证证据；“看起来类似”不构成等价。`adopt-via-separate-plan` 也不授权在本次审计中修改目标仓。

## 5. Changed-only 审计流程

1. 冻结并记录 old/new quick-start SHA，列出 `git diff --name-status old..new`。
2. 将差量按 capability ID 分组，忽略不属于批准范围的内容；发现混入项立即停止。
3. 对每个目标仓做只读身份、HEAD、status、import/reference 和对应实现/测试搜索。
4. 只比较该 capability 的消费者闭包、adapter 和 exclusions；按 2.1 的路径交集规则排除无关 WIP，不做全仓泛化重构建议。
5. 按字段模板写入矩阵，复核审计前后目标仓 status 完全一致。
6. 需要修改的每个目标仓各自创建计划并重新选择 `L0-L4`；不得批量套用 quick-start 实现。

## 6. 当前能力的审计边界

- `bounded-row-action-layout`：检查目标是否有 `ListRowActions`、标准 list recipe、静态动作宽度组合、table-width audit 和虚拟/fixed-right Browser Mode 消费。业务动作和权限不得复制。
- `file-preview`：检查 PDF.js/native/download 回退、source/session、abort/revoke 和 UploadFormItem adapter。不得把 iframe load 作为绘制成功，也不扩展到 Office、直播或领域播放器。
- `upload-presentation` / `file-picker`：2026-10-23 回流使用医院监测固定来源 `342d614c377751ec3012da114856bd943ea7cdc8`，quick-start 基线为 `1073b27c2c775dcb5074ad33d95f29b6300bb4d6`；底座最终 64 项 unit、19 项 Browser 与 build:test（含类型检查）及改动质量门禁通过，`newQuickStartRef` 固定为 `99a176da743c725bce96f45070850ac1555eab63`。检查 URL 附件、本地原始 File[] 和原生 UploadProps 三条路径及真实消费者；保留各目标的压缩、URL 兼容、回调、目录/SDK 状态机、模板权限与下载 owner。原生分支不得附加本地列表/数量限制或重放事件；自定义 children 未提供与显式 null 的语义分别验证。新建项目记录实际采用 SHA，旧项目的 oldQuickStartRef 未知时保留 unknown，按独立实施计划验证，不推断历史边界。来源 68 unit/19 Browser 仅为来源证据，不能提升下游证据等级。 2026-10-23 用户补充确认：在用的 quick-start 衍生管理后台均预先采用通用上传基础组件，不再以暂无业务消费者判为不适用；组件就绪与实际业务接入分别登记，接口/权限/完整载荷仍在业务接入时验证。退役及明确排除项目继续沿用原边界。
- `directory-batch-upload-contract` 与 `aggregate-nested-editor-concurrency`：仍为 candidate-only；只有真实业务命中完整适用条件时才建议独立计划，不进入组件目录。

## 7. 完成条件

- 矩阵中每行都包含可解析 refs、目标 consumer 证据、adapter/exclusions、证据等级、结果和下一步。
- 所有目标仓审计前后 `git status --short` 一致。
- 没有修改、提交、推送或创建衍生仓 PR。
- 无法通过硬门禁的目标明确标记 blocked，不生成采用结论。
- 已确认删除的项目标记 `retired-project` 并从未来目标清单移除，不再反复生成 identity/ref blocker。

## 2026-10-14 统一表单实施记录

用户已明确授权在五个在用后台实施同一强制表单规范，包含存量整改。此处记录获授权实施的来源及目标证据，不把只读审计意见当作实施授权，也不从来源通过数推导下游通过。批准运行时来源为 `dee59a3c6f3a4ec999c40e392956bab053a48c8c`，回流前底座为 `bda1b23555eea52f8b998e1c013ab4e0e4cacda7`；来源门禁60文件383项unit、build:test、改动lint及未变闭包6项Browser通过。

采用能力为 `form-presentation-contract`、适用的 `crud-form-drawer`、`form-controller-lifecycle` 及基础页生命周期/中性取消。每个目标按完整表单合同及其真实消费者比较；无法证实该能力的旧采用版本时填unknown，不产出伪造的old→new正式增量审计。Sentry实施前checker明确固定 `5b732ffd17fac02cd10088ba0a1b5ff456e819a7` 来源，历史9f2及后续F2包按实际历史保留，不能把存在的源码包推断为当时active来源。

| 目标 | 本轮已提交实现快照 | 采用/保留边界 | 当前目标证据 |
| --- | --- | --- | --- |
| gmxgy-admin-new | `1df3d4b3d9cc76223403dddcc033491db9f978b6` | 多数容器等价；Shared F3/F4、三处手工校验分流及60区域有界补证；old form-source unknown | 22新增动态+38历史有界；1521全套的旧重置等待失败恢复后受影响62通过，build/lint/原Drawer2 Browser通过。新商城WIP排除，逐行未验证限制保留。 |
| fzzx-admin | `93e30b0d3f457ac35c182d4926c317550e661017`（U7、U6/U5闭包与复核修复） | U6试点、U5 14项、U7 19项；双提交/业务状态/原URL/原上传合同保留；old form-source unknown | 最终全仓100文件951项为947通过/4失败；修正后123受影响分段、课程完整32通过，合并952互异unit分段通过；build:test及32归属代码lint通过。U6 Browser5/U5 Browser3/U7 Browser5按实际批次记录；根StrictMode与卸载晚到校验均有实际先失败证据；复核三修复的3套件86项、build/lint通过，最终957互异unit分段覆盖。 |
| monitoring-admin-for-tcm-hospitals | `4ce73d505a28364400993ec2fa5e47235ea6f5cc` | 8领域+1模板；开户凭据/409/本人会话/选项提交条件本地保留；old form-source unknown | 682互异unit、build/lint、16互异Browser分段通过；新增真实动画凭据交付时序先失败后修复，专家21项unit/7项Browser分段通过。账号5文件闭包与原WIP共同未提交，SMS任务改动排除。 |
| shoppp/apps/admin | `2bcb6f99eca07454433f97897e894db4831351a6` | 36消费者；仅Admin，locale/version/最近认证/幂等邀请/发布和媒体子写保留；old form-source unknown | 原773完整unit通过；简化后73复验、新增两项互斥测试完整14通过，最终775互异unit分段覆盖；build、改动lint、9 Browser通过。未接管API/storefront。 |
| sentry-lite/web | `6d259f2d1ddbd73a84cc276ca490ea2a01f1e861` | 13消费者；无普通右Drawer不装recipe；Basic真消费者采用、其他参考条目不冒充运行时；reauth/operationId/copy-once保留；old active source `5b732ffd17fac02cd10088ba0a1b5ff456e819a7` | 最终来源92文件完整重建、752unit及开发候选前置通过。QA123/125加成员用例恢复分段覆盖124/125；既有danger文字对比度3.26<4.5阻断L4，不能登记完整candidate verified。 |

各仓绝对路径、remote identity、起始/当前HEAD、dirty路径/归属及日志SHA在宿主忽略的实施证据目录保存。本文快照是代码采用身份，不宣称工作树外部WIP或人工视觉/真实业务环境已验证。最终互斥分类和实际采用SHA见各仓消费者/采用记录；代码复核收口单独登记。`oooooa/apps/pc`保持retired-project；用户排除training-management-admin，仅保留fzzx原跨系统兼容依赖。

最终实际简化和代码复核已完成，3项确认问题修复、1项候选经独立源码验证拒绝；源运行时身份不变。上述实现快照全部可解析，本轮只保存本地提交。Sentry完整候选、监测混合账号提交及真实业务/人工视觉验收保留各自边界，不能登记五仓无条件verified。

## 2026-10-15 Card 布局实施记录

本轮由用户明确授权实施，主计划为 [Card Layout Sync](../plans/2026-10-15-0134-refactor-card-layout-sync-plan.md)。两项能力 ID 为 `card-workspace-layout` 与 `standard-list-card-sections`，批准运行时来源固定为 `4369688c2bf2190043c12ba5a6888c39170969fe`，共享列表实践来源为 `gmxgy-admin-new@94e2d7365bbadcb09fb50165b03d9075f662636e`。底座24项 unit、1项 Browser与含完整类型检查的构建通过；后续文档提交不改变运行时 pin。

下表记录授权实施结果，区别于本文的只读审计流程。除 Sentry 明确旧 active source 为 `dee59a3c6f3a4ec999c40e392956bab053a48c8c` 外，其他目标旧布局来源为 `unknown`，不生成伪造的 old→new 正式增量结论。表内实现均已保存为本地提交；未推送或发布。

| 项目 / 本轮提交                                                                                                                          | 共享能力同步与验证                                                                                                         | 消费页采用与验证                                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [quick-start](card-layout-adoption.md) / `4369688c2bf2190043c12ba5a6888c39170969fe`                                                      | 规则、guardrail、recipe/catalog、单 Card recipe与既有测试完成；L3 3 suites/24 unit、1 Browser、build:test通过              | 既有table-query示例直接继承；动态标题、工具栏与720 Drawer保留。仅普通查询列表，图库不适用                                                                       |
| [gmxgy-admin-new](../../../gmxgy-admin-new/docs/ai/card-layout-adoption.md) / `18dc58ec0bfca5878ff3efd2317b6f01c5f70fb3`                 | 本轮仅L0证据文档；已有recipe和原4个WIP未改变，历史491互异unit及完整类型检查证据沿用原身份                                  | 61个直接业务文件及1模板，复用壳两入口已追踪；商品28回归及实际App验证沿用2026-10-14。商品初始状态历史图一对，视频/试题/CMS/反馈/评价等既有采用不重复实施         |
| [fzzx-admin](../../../fzzx-admin/docs/ai/card-layout-adoption.md) / `4599007ff6c984ae3a775a2966db80a160254e7f`                           | 在本地recipe增量同步，保留submitFilterRef、resetPageKey及分页扩展；14 suites/296互异unit分段通过、build:test通过           | 17个标准消费者与自定义排考采用；学员树/结果与排考局部适配。2 suites/5 Browser及actual App light前后、dark后态通过；交付两对图                                   |
| [医院监测后台](../../../monitoring-admin-for-tcm-hospitals/docs/ai/card-layout-adoption.md) / `90ad80265f5ffffb9efa844561c9f8950c2420b3` | 保留本地权限、formNavigation与partial恢复；15 suites/186互异unit分段、完整类型检查/build通过                               | 3个标准消费者与指标目录/结果采用；4 suites/16互异Browser分段通过，交付指标工作区一对图。账号回归是当前混合工作树证据，不能推广为既有账号WIP的提交验收           |
| [Shoppp Admin](https://github.com/hashencode/shoppp) / `7e40394ee154d6cc3ab4093d02da6f2b5462b9e0`                  | 仅apps/admin；保留locale、版本、权限、最近认证和分页；11 suites/120 unit、build:test通过                                   | 8个recipe消费者加Users/Invitations、Audit本地壳采用；5 suites/10 Browser通过。独立编辑/快照/发布/详情模块保留；仅普通查询列表，图库不适用                       |
| [Sentry web](../../../sentry-lite/docs/architecture/card-layout-adoption.md) / `6b1908935e9580a17aee4353206cae0a13144b50`                | 4 suites/105 unit、完整typecheck、build及foundation/fidelity通过；新包45份pristine/46个目的地重建，364份历史文件原字节保留 | 5消费者采用；4安全/凭据/恢复区保持独立外置，idle返回null。50个互异built Browser分段通过；交付两个安全读取恢复状态的图对，不申报正式visual/candidate/release批准 |

所有页面保留原API、权限、参数、请求/恢复owner、特殊摘要、顶部指标、动态标题、弹层、列宽、局部滚动及已有吸顶。独立纵向表单、详情、审核、图表和考试顶部概览保留边界。样式采用未引入公共wrapper、容器模式、额外状态机制或依赖。

门禁原始失败均保留：FZZX初次4项超时通过局部角色定位修正恢复，recipe一条未改`react-hooks/refs`提示用精确HEAD对照隔离；监测初次6项失败及Browser定位错误按各原用例复核，混合账号文件的唯一定位hunk独立保存、不暂存；Shoppp未改Collection probe的既存格式提示保留；Sentry既有英文列拖动等待失败在原用例定向通过。上述分段结果不表示初次命令全绿，未通过延长超时、全局hidden定位或修改业务行为绕过断言。

最终有界六仓代码复核run为`20261015-022543-636bedd8`：六个专项终态均无需要修复的发现。保留一项非阻塞建议：底座/监测已有摘要省略测试可补空分区缺席断言，当前生产guard正确。独立外部模型轮未运行，Bun-only及精确六仓归属范围不满足其runner前提；使用进程内adversarial视角，未启动外部作业。复核覆盖实现差量，最后的本矩阵和计划完成记录由宿主按L0核对，不冒充新的全项目审查。

六组十二张原图及hash索引在源仓`.artifacts/screenshots/2026-10-15-card-layout-sync/comparisons.md`、`comparisons.html`和`comparisons.json`。普通查询列表排除；新图采用同状态实际App固定样例，商品图明确标记2026-10-14历史身份。图片/日志/临时产物全部Git忽略，未提交。各仓remote身份、基线与最终HEAD、dirty归属、验证日志hash及复核receipt保存于源仓忽略的`.artifacts/verification/2026-10-15-card-layout-sync/`。医院16个原WIP文件hash相同，账号测试等于原文件加唯一任务hunk，FZZX记忆WIP hash相同；source原规范/商品WIP、底座旧未跟踪计划均保留。

## 2026-10-15 Card 同步完整性复核

用户进一步授权核对规范、recipe、测试、示例和实际消费页，并补齐缺口。本轮以六仓上表的完成快照为起点，重新检查本地规范及 metadata、recipe 呈现与插槽、测试断言、示例引用，以及全 src 的 imports/JSX/barrel/routes。五项均已核对完成，未发现需要修改生产实现或消费页的遗漏；实际缺口是部分空分区断言及持久模板 Browser 回归。各仓详细五项结论追加在下列采用记录，保留此前记录原字节。

| 项目 / 采用记录                                                                             | 消费闭包与特殊布局                                                                                       | 本轮补齐与验证                                                                                        | 本地提交                                   |
| ------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| [quick-start](card-layout-adoption.md)                                                      | 0业务、1模板；动态标题、工具栏和原 Drawer 保留                                                           | 原省略用例补 undefined/null 摘要只剩结果区；15 unit、typecheck、改动 lint/格式通过                    | `ca76e783d0eb61e923486cc05a7334bea2c9b8b7` |
| [gmxgy-admin-new](../../../gmxgy-admin-new/docs/ai/card-layout-adoption.md)                 | 61业务文件、1模板；直播公共壳两入口已追踪；函数式后插槽、摘要、顶部指标和独立考试模块保留                | 补空分区断言及真实模板 Browser；19 unit、1 Browser、typecheck、改动 lint通过                          | `2e87a3b16447a1a95ed761e9859ec9a038617d29` |
| [fzzx-admin](../../../fzzx-admin/docs/ai/card-layout-adoption.md)                           | 17业务文件、1模板、另1自定义排考；submitFilterRef、resetPageKey、学员树、排考和独立模块保留              | 补真实模板 CSS 与原 Drawer 的持久 Browser；1 Browser、typecheck、新文件 lint/格式通过                 | `cc7f68cc7898d505475998c721658202ec33d42f` |
| [医院监测后台](../../../monitoring-admin-for-tcm-hospitals/docs/ai/card-layout-adoption.md) | 3业务页、1模板、另1指标目录；formNavigation、partial恢复、目录宽度/局部横滚、凭据和角色反馈保留          | 补空分区、模板查询/表格共同 Card及真实模板 Browser；24 unit、1 Browser、typecheck、改动 lint/格式通过 | `fb1ce7ac9c9778071bfe4817fe141d58e78a30ba` |
| [Shoppp Admin](https://github.com/hashencode/shoppp)                  | 8业务recipe文件、1未注册参考例、另Users/Invitations及Audit本地壳；双资源控制器、安全恢复、主题快照等保留 | 既有 Report Browser实际消费共享recipe并保护CSS，参考例unit保护共同Card/Drawer，无缺口；本轮L0文档复核 | `af322c860cf125d74d621448121214c85b48c3c6` |
| [Sentry web](../../../sentry-lite/docs/architecture/card-layout-adoption.md)                | 5真实消费页；Issues采用固定来源示例；4个安全/恢复区独立外置，条件及owner不变                             | 既有真实布局/暗色/空区及安全条件覆盖完整，无缺口；本轮L0，未新增演示入口或修改来源包                  | `4dd310ac082540e2582e6f826191142b5fa24143` |

本轮按 L0记录与 L1测试补齐验证：4套 unit/组件测试合计58项通过，3套新增真实 Browser各1项通过，4个相关项目的 `bun run typecheck` 与改动测试 ESLint通过。Browser均使用真实生产 CSS 和本地 provider、只允许合成模板 GET 的 adapter，保护共同Card、16px内边距、1px主题线及原720px只读Drawer。未运行或累计历史L3/实际App/截图结果为本轮新证据；Shoppp/Sentry仅文档复核，未重复运行既有门禁。gmxgy recipe测试的整文件 Prettier在原HEAD也不通过，本次仅格式化修改区段，未改变其他旧格式；其余新增或改动测试格式通过。

上轮“空分区缺席断言”非阻塞建议已在本轮补齐，另补 gmxgy/FZZX/监测的持久模板 Browser与监测模板共同Card断言。运行时来源仍固定 `4369688c2bf2190043c12ba5a6888c39170969fe`；Sentry的45份pristine/46个adopted/6个reference及364份历史文件均未变，不重新生成来源包、更新pin或产生视觉/候选/发布批准。各仓实际业务、权限、接口、参数、恢复owner及本地扩展未修改。

本轮13个归属路径的有界代码复核run为 `20261015-093009-9b59e0b7`，correctness与进程内adversarial终态无发现；没有跨模型独立性声明。最后追加的本汇总由宿主按L0核对，不扩展为全分支或全项目审查。六仓仅保存上述本地提交，未推送；起点23个WIP路径逐项hash保持，监测混合账号测试整文件仍未暂存。原始命令日志、实际JSX清单、文件hash、完整review receipt和最终提交清单位于源仓忽略的 `.artifacts/verification/2026-10-15-card-layout-completeness/`。


## 2026-10-23 上传展示同步最终采用矩阵

本批按用户确认的医院监测来源同步计划执行；oldQuickStartRef 为 `1073b27c2c775dcb5074ad33d95f29b6300bb4d6`，newQuickStartRef 为 `99a176da743c725bce96f45070850ac1555eab63`。目标历史 adopted ref 未知时仍为 unknown，不用本批基线反推历史 pin。医院固定来源 `342d614c377751ec3012da114856bd943ea7cdc8` 的 68 unit/19 Browser 仅证明来源快照。

| 项目 | 结果 | 不可变运行时 / 目标提交 | 本轮独立门禁 |
| --- | --- | --- | --- |
| codex-admin-quick-start | verified | `99a176da743c725bce96f45070850ac1555eab63` | 64 unit、19 Browser、build:test（含类型检查）、ESLint/格式/diff |
| fzzx-admin | verified | `d839b827089deaae4600698b7f1d8adc9f833143` | 450 个互异 unit/消费者用例、22 Browser、typecheck；ESLint 无错误 |
| gmxgy-admin-new | verified | `0f0a689857d91b36df7a2095cd4ce88846822dfb` | 569 个互异 unit/消费者用例、17 Browser、typecheck；7 个基线 ESLint 错误保留 |
| Shoppp apps/admin | verified | `e8c3e12bf1153a18dceef8b31190c742ffd2103f`，分支 `codex/upload-presentation-sync` | 78 unit、17 Browser、typecheck；ESLint 无错误 |
| sentry-lite/web | not-applicable | 未修改 | 无上传组件或文件选择消费者；不安装占位组件 |


fzzx 初轮 444/445，gmx 初轮 562/564：三项现有 UI 用例在原超时下隔离复验通过，未放宽超时；随后新增的五项回归使最终互异覆盖分别为 450/569。Shoppp/底座新增五项后为 78/64，不累加重复运行。完整复核确认的批次反馈与实际焦点错误关联问题均已修正，四仓最终 Browser 串行运行通过。

全部 5/9/2 个适用独立入口分别在 fzzx/gmx/Shoppp 采用原生 FilePicker 通道；共享 URL/ListExcelActions 消费闭包、目录路径/批次、SDK owner、原件 File、业务请求、模板权限和 i18n 保留。真实材料 Modal、报名导入表格、商品媒体编辑器另有明暗主题业务组件对照（合成数据，无后台写）；Shoppp 长名收缩及 fzzx 重复约束已修正。截图和日志全部忽略，不作为产品发布、真实后台/SDK E2E、全后台移动端或屏幕阅读器验收。

Shoppp 另一任务期间提交 PDF 改动并切到 `codex/admin-pdf-loading`。本批以临时 index 保存固定 upload commit/ref，实际 PDF 分支、HEAD 和 index 未动；314 个 admin 源码/配置 blob 与测试文件逐一一致。当前 checkout 仍显示本批上传文件差量，全部已保存在上传同步分支，可在该分支审阅；不要求切走另一任务。gmx 原 Drawer 布局 WIP 字节保持、未提交。

详细消费者、执行命令、失败归因及 R1–R9/AE1–AE5 收口见 [医院来源仓验收记录](../../../monitoring-admin-for-tcm-hospitals/docs/2026-10-23-upload-sync-acceptance.md)。四仓仅本地提交，未推送、未创建 PR 或 worktree。

## 2026-10-23 上传基础能力补充采用

用户在前批交付后明确要求：在用的 quick-start 衍生管理后台即使暂无上传功能，也先同步通用组件和样式。本确认覆盖原计划 R9、U6 及后续工作条款中 Sentry 的无消费者排除项；原计划和上表保留其历史身份。`oooooa` 继续退役，`training-management-admin` 继续按原确认排除。

| 项目                                                                                               | 当前组件结论                                  | 来源 / 本地实现提交                                                                                   | 本批验证与业务边界                                                                                           |
| -------------------------------------------------------------------------------------------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| [Sentry Lite web](../../../sentry-lite/docs/architecture/2026-10-23-upload-foundation-adoption.md) | verified，implementation-tested；0 业务消费者 | upload source `99a176da743c725bce96f45070850ac1555eab63` / `de19300ac33c35e89464c04b476c22174522cd24` | L3：55 Vitest、18 Browser、typecheck、build:web、foundation/fidelity、改动 ESLint 通过；真实业务上传尚未接入 |

Sentry 预装 FilePicker、UploadFormItem、内部展示与文件检查，适配类型化中英文、Ant 图标与公共样式接口；传输、预处理和预览由后续业务调用方提供，无新增依赖、业务路由或上传端点。旧 upload adopted ref 为 unknown，不反推历史采用；目标起点为 `de5bc9379927585bf8a25583226184bca44f3779`，实施前 clean。新增独立五文件来源包，原 foundation pin `4369688c2bf2190043c12ba5a6888c39170969fe` 及历史包不变，CI 可独立重建而不依赖相邻 checkout。

完整代码复核 `20261023-235649-ceeb2ab9` 已完成；确认的只读/外部值覆盖期间旧预处理仍发起上传问题已先复现后修复，移除、卸载、覆盖后的迟到成功/失败均由真实浏览器输入验证，3 项发现全部收口。根 lint 的两份既存忽略脚本与 README 的既有整文件格式问题保留，未改全局配置规避。截图/日志忽略，无真实后台写入或发布/人工视觉批准。

至此，登记的在用衍生后台均有上传基础能力。quick-start、fzzx、gmx、Shoppp 沿用前批已验证实现，本批未改其运行时代码、未重复测试或累计历史通过数；新建项目继续记录实际来源 SHA。各项目的真实接口、权限、完整载荷和恢复合同仍在业务接入时验证。此次仅本地提交，未推送或创建 worktree。

## 2026-11-20 PDF 兼容构建同步

本批用户明确授权先回流 quick-start，再同步 fzzx、gmx 和 Shoppp Admin，并逐仓测试、构建、预览。capabilityId 为 `file-preview`；oldQuickStartRef 均为 `unknown`（不从工作树相似性推断历史采用），newQuickStartRef 固定为 `147b4e8f74d1de8cad39e3540baf31e190934a21`。本次实际差量比较基线为 `5db82a029d059b8ff2fae919b29ee34a181b4baf`，它不等同于目标历史 adopted ref。

deltaEvidence：该固定差量仅含 Rsbuild/Rstest 精确主入口 alias、CMap 复制、PDF 内容组件的稳定 options、独立兼容 Browser 回归与中文 CID 夹具、catalog、测试标准及采用/验收记录；没有 package/lock 变化。各目标用 `git show` 读取固定来源并作本地适配，没有整仓覆盖。

| projectIdentity | 目标起点 / 实施后 targetRef | branch / dirtyState | consumer / adapterAndExclusions | evidenceLevel / result |
| --- | --- | --- | --- | --- |
| [codex-admin-quick-start](https://codeup.aliyun.com/64c8abb277915b977f7b95d5/codex-admin-quick-start.git)；`/Users/studio/Documents/GitHub/codex-admin-quick-start`；本批来源仓 | `5db82a029d059b8ff2fae919b29ee34a181b4baf` / `147b4e8f74d1de8cad39e3540baf31e190934a21` | `codex/cross-repo-doc-references`；实施前 clean，归属修改已提交 | FilePreview、UploadFormItem；保留 lazy、三级回退、下载和会话清理 | implementation-tested；source verified |
| [fzzx-admin](https://codeup.aliyun.com/64c8abb277915b977f7b95d5/fzzx-admin.git)；`/Users/studio/Documents/GitHub/fzzx-admin` | `97c97500c2fb81bb72ee902ada9f48ec31418793` / `a7f682cf47e34aa998cf2fd04e564c2886d64eb5` | `codex/paper-evaluation-view-label`；3 个论文 WIP，overlap 为空，前后字节相同 | FilePreview、UploadFormItem 及论文/资源等本地反向消费者；保留 `/xxz/` 资源前缀、权限和 payload | implementation-tested；already-equivalent（本批实施后） |
| [gmxgy-admin-new](https://codeup.aliyun.com/64c8abb277915b977f7b95d5/gmxgy-admin-new.git)；`/Users/studio/Documents/GitHub/gmxgy-admin-new` | `33ae62bfe95d048da4324635d169b38cb1f5b206` / `1ae1e3311c29c3fe9314ea8b8a34180c684fbda2` | `codex/course-detail-live`；8 个课程 WIP，overlap 为空，前后字节相同 | FilePreview、UploadFormItem 及课程/素材/继续教育/论文等本地反向消费者；保留课程 WIP、app base、权限和 payload | implementation-tested；already-equivalent（PDF 能力，本批实施后；扩大消费者有 1 项既有超时） |
| [Shoppp Admin](https://github.com/hashencode/shoppp.git)；`/Users/studio/Documents/GitHub/shoppp/apps/admin` | `5ce6b154886612ede24cdab3df4d230649cd9143` / `d26153f77f5d233f42d382640dd12b238eebd7cc` | `codex/upload-presentation-sync`；实施前 clean，归属修改已提交 | FilePreview、UploadFormItem；保留 locale/useI18n、monorepo 依赖边界、权限、下载；API/storefront/contracts 不变 | implementation-tested；already-equivalent（本批实施后） |

各目标独立 L3 门禁：quick-start 69 unit / 14 Browser，fzzx 183 / 16，gmx 172 / 12 且另有 1 项课程 WIP 超时，Shoppp 70 / 10；四仓 build:test（含类型检查）与修改代码 ESLint/格式/diff 均通过。四仓各有 8 个实际打包组件场景及小米真机中文/重开/六页末页证明。独立组件预览使用合成材料，不等同于已部署业务页与真实后台附件 E2E。

riskAndNextStep：gmx 课程 WIP 用例在恢复原 PDF 文件、保持原 Rstest 配置的基线中仍超时；当前不宣称扩大消费者全绿，该业务 WIP 的后续修复由原课程任务持有。PDF 版本未降低，其他旧内核与真实发布环境尚未验证。详细命令、原始失败、四仓 receipt、归属和清理结果见[本批验收汇总](../2026-11-20-pdf-compat-sync-acceptance.md#四仓同步收口)，以及其中链接的目标仓验收记录。仅本地提交，未推送或创建 PR/worktree；其他衍生项目不在本轮修改范围。
