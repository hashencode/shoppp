# AI Docs 导航

核心开发规范统一在 [development-rules.md](development-rules.md) 维护。先遵守根 AGENTS 的授权边界，再读取该文件及本导航指定的适用资料；本导航不另维护第二份规则正文。

## 统一文档入口

[文档总导航](../README.md) 说明目录职责、命名和保留的项目例外；[开发规则](development-rules.md) 承接本项目持续约束。原必读顺序、记忆入口和各场景权威链继续按下文执行，文档整理不改变原验收状态。

本目录用于约束 AI 在后台项目中的实现方式，并沉淀迁移规则、检查清单与模板资产。

## 文档分层与权威顺序

- `AGENTS.md`：仓库级协作和执行协议。
- 本文件：任务入口与文档导航。
- `development-rules.md`、`page-recipes.yaml`、`component-catalog.yaml`：长期实现合同。
- `legacy-page-migration-workflow.md` 与专项迁移规则：旧页迁移合同。
- checklist、template 与错误模式：消费层资产，不得覆盖上层规则。

新页面或标准页面按 `AGENTS.md` 的 Mandatory Read Order 执行。旧页迁移时，先读
`legacy-page-migration-workflow.md`，再按其中顺序读取核心规则、路由、权限和专项迁移规则。
若旧页迁移工作流与通用页面规则冲突，以迁移工作流为准；接口、权限、路由等事实以当前项目
源码和明确的业务权威文档为准，不从模板或来源项目猜测。

页面目录与复用边界以 `development-rules.md` 第 6 节为准：`templates` 放参考示例，业务页面放在 `src/pages/<domain>/`，运行时公共能力放在 `shared`。
`business-map.yaml` 分开记录实际业务与示例映射；`page-recipes.yaml` 分开声明参考页面和运行时复用入口。

## 核心规则

- [development-rules.md](./development-rules.md)
  - 当前项目的 AI 实现硬约束
- [drawer-form-layout-rules.md](./drawer-form-layout-rules.md)
  - 720px 右 Drawer 的单列、双列、关联行与全宽空间判断
- [page-recipes.yaml](./page-recipes.yaml)
  - 页面 recipe 与表单选型基线
- [component-catalog.yaml](./component-catalog.yaml)
  - 可复用组件清单
- [page-guardrail-recipes.md](./page-guardrail-recipes.md)
  - 页面级 guardrail
- [shared-capability-sync.md](./shared-capability-sync.md)
  - 跨项目通用能力的准入、适配边界和本地验证记录
- [downstream-capability-audit.md](./downstream-capability-audit.md)
  - 新建/既有衍生项目的 revision 记录、changed-only 采用审计和 dirty overlap 停止条件

## 列表 / 表单迁移规则

- [legacy-page-migration-workflow.md](./legacy-page-migration-workflow.md)
  - 从其他后台迁移页面时的执行顺序与取舍规则
- [list-migration-rules.md](./list-migration-rules.md)
- [form-migration-rules.md](./form-migration-rules.md)
- [list-action-guidelines.md](./list-action-guidelines.md)
- [list-column-width-rules.md](./list-column-width-rules.md)
  - 列表操作列固定宽度计算规则
- [legacy-page-migration-error-patterns.md](./legacy-page-migration-error-patterns.md)
  - 迁移高频错误模式与修复方向

## 旧页迁移资产

- [legacy-page-migration-checklist.md](./legacy-page-migration-checklist.md)
  - 详细版迁移检查清单
- [legacy-page-migration-pr-self-check.md](./legacy-page-migration-pr-self-check.md)
  - 可直接贴进 PR 描述的完整自检模板
- [legacy-page-migration-pr-self-check-lite.md](./legacy-page-migration-pr-self-check-lite.md)
  - reviewer 快速扫的 10 条必查版
- [migration-map.template.yaml](./migration-map.template.yaml)
  - 机器可读迁移映射模板；复制为项目自己的事实文件后再填写

## 脚手架实例化

- [scaffold-instantiation-checklist.md](./scaffold-instantiation-checklist.md)
  - 从 quick-start 创建新项目后核对项目身份、品牌、存储键、环境、路由菜单与示例 API

## 任务入口

开始任务时先分类，再进入对应权威链：

- 纯文档、注释或分析：按 `docs/testing-standards.md` 选择 `L0`，只检查改动与引用一致性。
- 局部修复：读取与改动直接相关的规则和源码，按实际风险选择 `L1-L3`。
- 新页面 / 标准页面：执行 `AGENTS.md` 的 Mandatory Read Order。
- 旧页迁移：执行下方迁移入口与 `legacy-page-migration-workflow.md`。

所有任务都必须在计划或进度中记录所选 `L0-L4`；等级定义、升级条件和去重规则只以
[testing-standards.md](../testing-standards.md) 为准。

### 新页面 / 标准页面

执行 `AGENTS.md` 的 Mandatory Read Order；表单先按 `development-rules.md` 第 3.1 节选择容器，Drawer 再读 `drawer-form-layout-rules.md`，按 recipe 输出计划并实施。

### 旧页迁移

先读 [legacy-page-migration-workflow.md](./legacy-page-migration-workflow.md)。页面映射不清楚时，
复制 [migration-map.template.yaml](./migration-map.template.yaml) 建立本项目事实记录；未知值保留
`null` 或 `not-run`，不得猜测。

### 通用能力回流

先读 [shared-capability-sync.md](./shared-capability-sync.md)，确认 Generic contract、本地 adapter
和排除项。代码、依赖、测试和文档必须在目标项目本地落地；禁止跨仓 import、复制业务 endpoint、
权限键、菜单或品牌。

回流完成后需要传播到衍生项目时，再读 [downstream-capability-audit.md](./downstream-capability-audit.md)。
新建项目记录实际采用的 immutable quick-start revision；既有项目只在 old/new revision 都可解析且
目标 dirty overlap 已排除时做 changed-only 审计。审计本身不授权修改目标仓。

### 从脚手架创建项目

先记录采用的 quick-start commit SHA，再完成 [scaffold-instantiation-checklist.md](./scaffold-instantiation-checklist.md) 后开始业务开发。

## 推荐使用顺序

1. 先读 [development-rules.md](./development-rules.md)
2. 做旧页迁移时，先看 [legacy-page-migration-workflow.md](./legacy-page-migration-workflow.md)
3. 按页面类型阅读 [list-migration-rules.md](./list-migration-rules.md) 或 [form-migration-rules.md](./form-migration-rules.md)
4. 落地前用 [legacy-page-migration-checklist.md](./legacy-page-migration-checklist.md)
5. 提 PR 前，用 [legacy-page-migration-pr-self-check.md](./legacy-page-migration-pr-self-check.md)
6. reviewer 快速扫，用 [legacy-page-migration-pr-self-check-lite.md](./legacy-page-migration-pr-self-check-lite.md)

## 协作与接口入口

- 协作约定与实现规则已合并到上方核心规范，按任务读取相应章节；原权威顺序和迁移工作流继续生效。
- [API 资料导航](../api/README.md)：接口来源、当前实现与资料维护边界。
- 原有规则正文、采用记录、迁移清单与验收证据保留原位；历史结果不因本次整理重新计为当前通过。
