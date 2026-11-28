# List Column Width Rules

适用范围：后台列表页的操作列和关键标识列。

## 1. Core Rule

操作列布局必须在开发阶段按全部可达有序动作组合静态计算。禁止依赖运行时测量撑开列宽或决定换行。

所有可见动作直接展示。单行最终宽度不超过 `280px` 时保持单行；超过时按原顺序选择稳定的连续双行切分。最佳双行仍超过 `280px` 属于不支持，必须由静态审计阻断。

## 2. Calculation

默认口径：

- 每个中文字符按 `14px`
- 2 字按钮按 `28px`
- 4 字按钮按 `56px`
- 相邻按钮的 `Divider` 占位按 `17px`
- `middle/small` 密度列内余量为 `16px`，`large` 为 `32px`
- 支持的操作列宽度上限为 `280px`

公式：

```text
sum(contentWidth) + 17 * (visibleActionCount - 1) + densityPadding
```

示例：

- `查看`（middle）：`28 + 16 = 44`
- `编辑 + 删除`（middle）：`28 * 2 + 17 + 16 = 89`
- `查看 + 编辑 + 删除`（middle）：`28 * 3 + 17 * 2 + 16 = 134`
- `查看权限 + 编辑 + 删除`（large）：`56 + 28 + 28 + 17 * 2 + 32 = 178`

双行计算只在相邻动作之间尝试切分，选择“较宽一行”最小的方案；若并列，选择更早的切分点。每一行只计算行内 `Divider`，两行边界不保留分隔符。

## 3. Code Requirements

- 为每个动作声明稳定 key 和 `contentWidth`，并列出全部可达有序组合
- 页面通过 `resolveActionColumnLayout` 同时取得 `mode`、`maxRowContentWidth`、`columnWidth` 和 unsupported 结果
- `ListRowActions` 与表格列必须消费同一份 layout 结果，避免 mode、行预算、列宽和 `scroll.x` 漂移
- 互斥动作只计算同一分支可同时出现的一组
- 权限放开时可能同时出现的动作必须纳入计算
- 所有可见操作项默认直出，不得用“更多”、裁剪或重排伪装合规
- 动态文案、动态 key 或 custom render 无法可靠声明宽度时，必须补人工/Browser Mode 复核

## 4. Recipe Helper

标准 recipe 暴露 `resolveActionColumnLayout(reachableContentWidthCombinations)`，并按当前 density 返回完整 layout。旧的 `resolveActionColumnWidth` 仅为非标准调用保留兼容出口，不得用于新的标准列表页。

业务页必须提供静态可达组合；recipe 负责加上 density 余量并同步更新最终列宽与 `scroll.x`，不读取 DOM 测量结果。

## 5. Audit Workflow

修改或新增表格列宽前，先运行静态审计：

```bash
bun run qa:table-widths
```

审计报告用于快速发现：

- 缺少 `width` 的高置信列定义
- 缺少 `scroll.x` 的 `Table`
- 已知列宽总和大于当前 `scroll.x` 的表格
- 使用动态列或无法解析宽度的人工复核项
- 标准列表仍使用旧 width resolver、动作 key/宽度/组合不完整或最佳双行超过 `280px`

静态审计只负责发现问题，不自动修复代码。模板仓库只沉淀通用检查口径；具体业务项目仍应结合真实接口数据和页面视觉复核固化最终列宽。

默认命令为非阻断报告模式，适合在已有历史表格的仓库中先落地工作流。若后续要接入 CI 阻断，可使用：

```bash
bun run qa:table-widths -- --strict
```
