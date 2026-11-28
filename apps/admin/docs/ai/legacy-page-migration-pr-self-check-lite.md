# 旧页迁移 PR 自检模板（核心必查版）

适用范围：reviewer 或作者在 PR 页快速扫一遍，只查最容易出问题的核心条目。

- [ ] 表单已按 `development-rules.md` 第 3.1 节选择容器，再归类结构；页面已明确归类到正确 recipe，没有把标准页散装实现
- [ ] 普通筛选项没有使用 `custom`
- [ ] 日期范围没有使用 `custom + RangePicker`
- [ ] 列表查询不是“改筛选就自动请求”，而是点击“查询”后请求
- [ ] 常规 footer、有效 dirty、busy 同步锁、退出 session、一次刷新与读失败仅重读符合合同；右 Drawer720只验不小于720桌面
- [ ] 表单没有无依据设置 `requiredMark={false}`
- [ ] 业务状态限制没有从单字段扩大到父 Form、整页或无关自定义控件；真实控件、payload 和 reset 已验证
- [ ] 详情优先复用了 `readonly`，没有无理由单独造 detail page
- [ ] 编辑/查看/详情路由遵守“列表路径前缀 + 子路径”
- [ ] `Navigate / useNavigate` 只从 `react-router-dom` 引入
- [ ] 操作列宽度已按“可见动作集合”计算，并写了注释
- [ ] 旧行为或迁移后新规则有独立证据，旧仓当前 `HEAD` 没有被单独当作行为事实
- [ ] 若有重排，已核对业务排序基数/分页偏移、完整 payload 与 reload；共享组件没有统一生成业务 `sort`
- [ ] 已按 `docs/testing-standards.md` 选择 `L0-L4` 并完成对应 focused checks：迁移行为仍覆盖 happy path、edge case 和关键跳转；`L3` 已用引用与 workspace 依赖证据界定影响，无法界定才升 `L4`；最终 typecheck/build 不重复，必要 Browser Mode/E2E 未弱化

## 快速备注

- recipe：
- 是否有业务 override：
- 是否使用 legacy 接口：
- 本次最大风险点：
- 验证等级、理由与结果：
