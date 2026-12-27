# Testing Standards

## 1. Goal

统一测试质量基线，确保新增页面测试具备可维护性、可回归性和生产可用性。

本文件是仓库内验证等级、升级条件和命令去重规则的唯一详细政策来源。其他工作流、checklist
和 PR 模板只引用或投影本文件，不另建竞争口径。

## 2. Verification Levels (Mandatory)

执行任何任务前，先按实际改动选择一个等级并记录理由；默认选择能够覆盖风险的最低等级。

| Level | 适用范围                                                                                                   | 必须验证                                                                                                                                                                             |
| ----- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `L0`  | 仅文档、注释、分析或不影响运行产物的说明变更                                                               | 限定改动路径检查 diff、格式和交叉引用一致性；不运行测试、typecheck 或 build                                                                                                          |
| `L1`  | 局部非行为改动，例如样式、不被运行时/路由/权限/构建链消费的静态数据，或不改变业务分支的机械调整            | changed-file 质量检查；按风险做一次必要 smoke。可执行配置至少升到 `L2`；纯样式至少检查目标页面/组件，不默认扩大到全仓                                                                |
| `L2`  | 普通局部行为变更、新页面或可由明确测试边界覆盖的旧页迁移                                                   | focused tests + changed-file lint/质量检查；代码稳定后运行一次 `bun run typecheck`，或由包含同一类型检查的 build 替代                                                                |
| `L3`  | 共享组件、共享 hook、路由/权限基础设施或跨页面行为变更                                                     | 先用 import/reference 搜索与 workspace dependency metadata 列出受影响 consumers 和 suites，再运行这些 focused tests；按真实浏览器风险补 Browser Mode/E2E，并在最后运行一次 typecheck |
| `L4`  | 发布收口、依赖或构建链升级、用户明确要求全量检查、无法用证据界定影响范围，或项目明确要求的批次/PR closeout | 全量 `bun run test`，以及对应环境 build/发布门禁；按发布合同运行 Browser Mode/E2E。build 已包含 `tsc -b` 时不得另跑 `bun run typecheck`                                              |

补充口径：

- `L3` 的受影响范围必须有证据：至少包含 `rg` import/reference 结果，并结合当前 workspace/package
  依赖关系，沿 barrel/re-export、路径别名和 workspace 依赖展开反向 consumer 闭包，再为每个 consumer
  映射对应 suite。只有无法据此界定 consumers 或 suites 时才升级为 `L4`。
- focused test 使用仓库现有命令并限定文件或 suite，例如 `bun run test <test-file>`；不要为了
  “更保险”改成全仓 `bun run test`。
- 先核对就绪信号、断言和并发影响，再按证据局部调整异步等待或用例超时；不统一放宽超时，也不固化历史秒数。
- 本仓库当前没有独立 lint script；不得臆造命令。需要 changed-file 质量检查时，使用任务已配置的
  formatter/linter 或静态审查，并在结果中写明实际命令与范围。
- 同一代码状态下，等价检查只运行一次。较广检查已经覆盖较窄检查时，不再补跑较窄检查。
- `bun run build:test` 与 `bun run build:production` 都包含 `tsc -b`，可替代单独 typecheck。
- 遇到与本次改动无关的既有失败时，记录命令、失败位置和隔离证据；不要无限重跑。若失败阻止
  判断本次改动是否正确，再升级范围或报告阻塞。

## 3. Test Layering (Mandatory)

1. Rstest + jsdom: 默认层，用于单元/组件测试与快速反馈。
2. Rstest Browser Mode: 用于真实浏览器行为验证，补齐 jsdom 盲区。
3. Playwright E2E: 用于关键业务链路的端到端冒烟验证，少而精。

## 4. Naming and Placement (Mandatory)

- Unit/Component: `src/**/*.test.ts(x)` 或 `src/**/*.spec.ts(x)`
- Browser Mode: `src/**/*.browser.test.ts(x)`
- E2E: `e2e/**/*.spec.ts`

推荐测试命名格式：

- `it('should <behavior> when <condition>')`

## 5. Minimum Coverage Checklist

### 5.1 List Page

- 首次加载成功渲染
- 筛选变更不自动请求，点击“查询”后请求
- 异步初始化就绪后，按请求基线验证操作增量；明确只初始化一次的场景仍断言精确次数，不用基线吸收多余请求。
- 重置筛选恢复默认
- 新增/编辑/查看跳转正确
- 接口失败态（标题 + 描述 + 恢复动作）
- 空态提示与恢复动作
- 权限测试：无写权限用户不可见写操作
- 脏行缺少执行主键时，分别验证授权动作的 visible 与 disabled；不能只断言动作存在或消失
- 至少一个参数或数据边界场景
- 行操作使用 bounded layout 时，覆盖 280px 单行/双行阈值、隐藏动作回到单行、行边界无多余 Divider，以及最佳双行仍超限的 strict audit 失败
- 虚拟表格或 fixed-right 操作列启用双行时，至少用 Browser Mode 覆盖混合行高、横向/快速滚动和 light/dark，无重叠或裁切

### 5.2 Form Page

- 普通维护 `add / modify / readonly` 三态；轻量 Modal 只验证实际模式，不补造路由或模式
- 非法 `mode` 参数错误态
- `readonly` 提交阻断（UI 与行为都验证）
- 已选容器的成功反馈与关闭/离页；每个受影响父内容只刷新一次，确认不再读
- 校验零写且无 API 错误；确定写失败保留输入；成功后的读取失败保留旧数据、仅重读原查询
- 权限拒绝（403）
- 至少一个字段边界（空值/超长/非法类型）
- 存在业务状态限制时，操作真实字段/自定义控件并断言保存 payload 与 reset；只断言父 Form disabled 不构成覆盖

### 5.2.1 Drawer / Modal 生命周期

- 容器和 footer 消费 `docs/ai/development-rules.md` 第 3.1 节；所有右 Drawer 固定720，布局按 `drawer-form-layout-rules.md`。
- 有效 dirty 覆盖回填、改回原值、业务 reset、header/遮罩/Esc 的一次确认和继续编辑。
- readonly 程序化零写、同 tick 重复提交、上传/附加写 busy 关闭阻断。
- 退出动画前保留实例，父目标固定，迟到详情/提交回调与关闭清理隔离；嵌套浮层先消费 Esc。
- 普通 Drawer 保存成功验证非阻塞 `topRight` 成功 Notification（不弹结果 Modal、固定 `key` 防堆叠）与一次刷新；写失败保留输入并弹出居中错误 Modal（叠加时 `Esc`/遮罩不关闭外层抽屉，卸载时清理错误弹窗）；非阻塞刷新失败以 `Alert` 展示且重试只读。
- 浏览器只用于真实 motion/portal/CSS/Esc/频道行为；右 Drawer 仅验不小于720桌面，footer可达、body无横向溢出及代表性内容可读；不新增窄窗口或焦点管理要求。
- 来源测试只能作行为描述；目标用自己的框架、fixture 和实际消费者验证，不能以来源通过数替代本地证据。

### 5.3 Reordering

- 存在拖拽、上下移动或动态列表重排时，测试完整重排数组、业务顺序 payload 与 reload；只断言 DOM 顺序不构成覆盖
- 排序基数按页面合同断言，可为 0 基、1 基、分页偏移或数组顺序；测试不得要求共享组件统一生成业务 `sort`

### 5.4 Security Minimum Set

- 当前项目权威权限矩阵单测（角色到权限）；脚手架仓库只验证模板演示矩阵
- 写操作权限阻断（入口与行为）
- 路由参数非法/缺失拦截
- HTTP 错误归一化（timeout/404/5xx/unknown）

### 5.5 File Preview

- PDF 兼容回归在独立浏览器上下文、首次导入模块前移除 `Promise.withResolvers` 并禁用原生查看器，验证中文 CID PDF 实际绘制、CMap 资源和关闭重开；不能只断言 Canvas 存在
- PDF 回退覆盖 PDF.js 模块加载、Document 加载或 render boundary 失败进入 native，以及 native 可观测失败进入 download
- source A→B→A、同源关闭后重开、受控关闭和 StrictMode 下，旧 session 的 promise/callback 不得改变当前预览
- native fetch 必须覆盖 abort 与 Blob URL revoke；iframe 监听先于 `src` 赋值，且测试不得用 iframe `load` 证明 PDF 已绘制
- 图片、视频、unknown、显式下载、`modalStyles` 和 UploadFormItem 接入保持原合同

## 6. Definition of Done (Testing)

- 已记录所选 `L0-L4`、选择依据、实际命令与结果，且该等级要求的检查通过
- 每个新增功能至少包含：
  - 1 个 happy path
  - 1 个 failure/edge path
- 不允许仅“渲染存在”断言，必须覆盖用户动作与结果
- 不要用页面主标题（如 route `title` 或页头文案）证明页面加载成功；优先断言业务内容、关键控件、表格列、空态/错误态标题或可执行恢复动作。
- 清理重复标题或调整页头来源时，必须同步更新旧的 `getByText('页面标题')` 断言，避免测试反向要求页面内容区保留重复主标题。
- 占位页面不得保留误导性通过测试

## 7. Browser Mode vs Playwright E2E Guidance

- Browser Mode 适用：真实 DOM/CSS/浏览器 API 行为验证。
- Playwright E2E 适用：登录、跨页面、权限链路、后端联动的完整旅程。
- 推荐比例：70% jsdom、20% Browser Mode、10% E2E。
- E2E 的关键业务链路、安全边界和发布门禁不得因采用比例验证而弱化；是否执行由变更风险、
  `L3/L4` 条件和明确的交付合同决定。

## 8. Workflow Rule (Mandatory)

在创建或修改测试文件前，必须先阅读本文件；若与历史做法冲突，以本文件为准。

## 9. Template Files

- 新页面单元/组件测试模板：`src/test/templates/new-page.test.template.tsx`
- Browser Mode 模板：`src/test/templates/new-page.browser.test.template.tsx`
- Playwright E2E 模板：`e2e/templates/new-flow.e2e.template.spec.ts`

## 10. E2E Login Credentials

- 浏览器/E2E/API 调试登录信息统一读取 `E2E_TEST_USERNAME` / `E2E_TEST_PASSWORD`。
- 调试时必须按当前运行环境选择对应 env 文件：`development` 使用 `.env.development`，`test` 使用 `.env.test`，`production` 使用 `.env.production`。
- 不要把真实账号密码写进 spec、docs 或 memory。
- E2E 模板必须在变量缺失时 fail fast，避免继续使用硬编码示例账号。

## 11. Playwright Execution and Artifacts

- 无凭据公共入口冒烟：`bun run test:e2e -- e2e/scaffold-smoke.spec.ts`。
- 子路径冒烟：`PUBLIC_APP_BASE=/admin bun run test:e2e -- e2e/scaffold-smoke.spec.ts`。
- 仅校验用例发现：`bun run test:e2e -- --list`。
- 默认由 Playwright 启动 `test` 模式开发服务器；连接外部环境时显式设置 `E2E_BASE_URL`，切换环境文件时设置 `E2E_ENV_MODE`。
- 登录态文件只能写入已忽略的 `playwright/.auth/`，禁止提交到仓库。
- `test-results/`、`playwright-report/`、`blob-report/` 可能包含页面截图、trace、请求数据或业务信息，均不得提交；应按最短必要周期保留并在共享前人工检查。
