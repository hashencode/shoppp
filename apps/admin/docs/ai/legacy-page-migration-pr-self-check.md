# 旧页迁移 PR 自检模板

适用范围：从 legacy admin 页面迁移到当前项目后，提交 PR 前的最小自检。

使用方式：复制到 PR 描述，逐项勾选；未满足项不要合并。

## 一、页面归类

- [ ] 已明确页面属于哪种 recipe：`list-query-standard` / `form-drawer-basic` / `form-modal-lightweight` / `form-three-mode` / `profile` / `business override`
- [ ] 已说明为什么复用现有模板，而不是散装实现
- [ ] 若做了独立详情页，已说明为什么不能复用 `readonly` 表单

## 二、筛选区

- [ ] 普通筛选项已优先使用模板字段：`input` / `select` / `date` / `date-range`
- [ ] 没有使用 `custom + RangePicker` 实现日期范围
- [ ] 没有使用 `custom + Select` 实现可搜索下拉
- [ ] 筛选项变更不会自动触发查询，请求只在点击“查询”后发送（`重置` 除外）
- [ ] 桌面端已确认筛选项同行显示正常，没有因为自定义实现导致换行

## 三、表单与详情

- [ ] 已按 `development-rules.md` 第 3.1 节分别选择容器和结构；普通维护三态完整，轻量 Modal 仅实际模式
- [ ] 右 Drawer 720px，仅桌面不小于720的内容/校验/footer 已按布局规则验证
- [ ] 常规 footer、dirty 继续编辑、busy 同步锁、退出 session/迟到回调符合合同
- [ ] 校验零写、写失败保留输入、每父内容成功一次刷新、读取失败仅重读，专用结果 owner 保留
- [ ] 没有无依据设置 `requiredMark={false}`
- [ ] `readonly` 模式下保存/重置/提交动作已禁用或硬阻断
- [ ] 参数非法、详情失败、详情成功三种首屏状态已覆盖
- [ ] 业务状态限制已按字段/动作拆分，没有把单字段禁用扩大到父 Form、整页或无关自定义控件
- [ ] 已操作真实字段/自定义控件，并验证保存 payload 与 reset

## 四、路由与跳转

- [ ] 已选独立页安全新开页；迁弹层后的合法旧 URL/参数/来源保留，兼容路径遵守“列表路径前缀 + 子路径”
- [ ] 路由组件只从 `react-router-dom` 引入 `Navigate` / `useNavigate`
- [ ] 已手工点测新增、编辑、查看入口，确认无运行时错误

## 五、列表内容区

- [ ] 操作列宽度已按“同一时刻可见的按钮集合”计算
- [ ] 若使用“更多”聚合，列宽已按聚合后的可见集合重算
- [ ] `ACTION_COLUMN_WIDTH` 上方有计算注释，且注释与常量一致
- [ ] 同域主标识列宽度已和现有页面对齐
- [ ] 同类资源编号列宽度已和现有页面对齐

## 六、权限与交互

- [ ] `readonly` 访问走读权限，`add/modify` 走写权限
- [ ] 行操作按钮权限已核对
- [ ] 至少验证过一种“有页面权限但无按钮权限”的场景
- [ ] 危险操作使用了二次确认
- [ ] `visible / disabled / execute key / fallback key` 已分别核对，执行主键缺失不会让旧页可见的授权动作静默消失

## 七、接口与状态

- [ ] 接口路径和方法已和 `docs/api/api.md` 对齐；若暂用 legacy 接口，已在 PR 说明中写明
- [ ] 关键路由参数（如 `id` / `resourceId` / `ownerId`）已显式校验
- [ ] 列表/详情已覆盖 `loading / empty / error / partial` 中适用状态
- [ ] 旧行为与迁移后新规则均有独立证据；旧仓当前 `HEAD` 未被单独当作线上事实，证据不足项保持 `uncertain`
- [ ] 若有重排，identity、排序基数/分页偏移、提交范围、写接口、失败恢复和 reload 合同已冻结

## 八、验证

- [ ] 已按 `docs/testing-standards.md` 记录所选 `L0-L4` 与选择依据
- [ ] 已列出实际验证命令和结果，且只执行所选等级要求的范围
- [ ] 至少补了 1 条 happy path 测试
- [ ] 至少补了 1 条失败或边界测试
- [ ] 已完成一轮关键跳转链路手工点测
- [ ] 若有重排，测试已覆盖完整重排数组、业务顺序 payload 与 reload，而不只是 DOM 顺序
- [ ] 若为 `L3`，已用 import/reference 搜索与 workspace 依赖关系列出受影响 consumers/suites；无法界定时已升到 `L4`
- [ ] 最终 typecheck/build 只运行一次，build 含类型检查时未重复 typecheck，较广检查覆盖较窄检查时未重复执行
- [ ] 涉及真实浏览器、登录、跨页面、权限链路或发布门禁时，已保留所需 Browser Mode/E2E

## 九、PR 备注

- 本页属于的 recipe：
- 本次复用的模板/组件：
- 本次保留的业务 override：
- 本次仍未收敛的问题：
- 是否使用 legacy 接口：
- 验证等级与理由：
- 验证命令与结果：
