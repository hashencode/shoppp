<!-- agent-config:begin -->
# Shoppp 项目规则

- 按产品顺序实施、编写或变更计划、更新检查点或候选证据前，读取 shoppp-delivery-plans。产品主导航是 docs/plans/2026-08-13-001-refactor-shoppp-product-master-plan.md，当前工作以其指向的计划为准。
- 修改产品界面时使用 product-ui-copy；涉及表单、交互组件、键盘操作、焦点或可访问性验收时同时使用 shoppp-accessibility。

- Shoppp is one product. Current product template names are `fashion-store` and `decor-store`; the
  older `fashion` implementation is retired, and `decor-store` currently maps to the legacy code ID
  `decor` until a deliberate migration. Implementation boundaries do not create products or make
  `decor-store` block a `fashion-store`-only candidate.
- Formal cross-template regression belongs to DC3. Non-target compatibility observations do not
  block a candidate unless that template is explicitly included in the frozen Candidate Template
  Matrix.
- Keep one long-lived primary Shoppp worktree for ordinary development. A branch or worktree name
  does not limit that checkout to one template, and Fashion Store and Decor Store do not require
  permanent separate worktrees.
- Create a temporary worktree only for actual concurrent isolation. Record its branch/ref, owner,
  purpose, and cleanup condition when it is created; remove the checkout when that condition is met
  without inferring any product, template, U, DC, or PG status change.
- Removing a worktree never authorizes deleting or merging its branch, PR, tag, evidence, or product
  plan. Validate exact paths, links, dirty content, and ref reachability before destructive cleanup.
- Before removing a dirty worktree, stop known writers and retain the exact tracked, untracked, and
  material ignored-path manifests plus the removal command. A force removal requires an exact-path,
  plan-scoped approval and cannot be inferred from a prior cleanup or from branch containment alone.
- Shoppp currently has one developer. Ordinary development does not require a pull request: use
  local verification and the governed branch/main workflow without creating or waiting for an
  unnecessary PR. Create a PR only when the user explicitly requests one or a concrete
  multi-contributor, external-review, or repository-policy requirement makes it useful.
<!-- agent-config:end -->
