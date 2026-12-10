<!-- agent-config:begin -->
# Admin App Rules

These rules apply only to `apps/admin`. Repository-root rules still apply, and this file takes
precedence only for work inside the admin subtree. It does not define verification policy for other
Shoppp applications or packages.

## Mandatory Read Order

Before implementing a new or standard admin page, read the same sequence as
`codex-admin-quick-start`:

1. `docs/ai/development-rules.md`
2. `docs/ai/business-map.yaml`
3. `docs/ai/page-recipes.yaml`
4. `docs/ai/component-catalog.yaml`
5. `docs/testing-standards.md`
6. `src/routes/routes.config.ts`
7. `src/infrastructure/auth/permissions.ts`

Then read `docs/ai/shoppp-local-rules.md`: the Shoppp-only rules (i18n, input necessity, feedback,
column layout), the listed differences from the template, the merchant glossary, the seven page
layouts, and the custom-page exception list. Files in `docs/ai/` other than `business-map.yaml`,
`shared-capability-sync.md`, `card-layout-adoption.md` and `shoppp-local-rules.md` are verbatim
template copies; put Shoppp changes in `shoppp-local-rules.md`, never in those copies.

For legacy-page migration, follow the read order in
`docs/ai/legacy-page-migration-workflow.md`, then apply the action and form layout checks in
[the Shoppp page layout rules](docs/ai/shoppp-local-rules.md#8-页面版式).

## Unified form contract

Container and form structure are separate decisions under `docs/ai/development-rules.md` §3.1. All right
Drawers use 720px; read `docs/ai/drawer-form-layout-rules.md` before form layout work. Keep local
locale, permissions, API payloads and security recovery. Shared adoption evidence is recorded in
`docs/ai/form-standard-adoption.md`; capability adoption does not complete business-page migration.

## Desktop scope

Design and verify the admin for desktop browsers. Apply the [Shoppp viewport policy](docs/ai/shoppp-local-rules.md#6-与模板条款的本地差异) when choosing responsive layouts and acceptance checks.

## Page placement

- Follow `docs/ai/development-rules.md` section 6 for page placement and dependencies: templates are reference examples; business modules belong in their business directories.

## Proportional Verification

- Before running verification, select `L0-L4` from `docs/testing-standards.md` based on the actual
  admin change scope and state the choice in the implementation plan or progress update.
- Default to focused verification. Do not upgrade to app-wide tests, builds, Browser Mode, E2E, or
  monorepo-wide quality checks without a documented escalation condition.
- Run each required gate once after the relevant code stabilizes. Do not repeat a narrower check
  after an equivalent broader check, and do not run a standalone typecheck when the selected build
  command already includes it.
- Isolate and report unrelated pre-existing failures with evidence; do not repeatedly rerun them
  hoping for a different result.

`docs/testing-standards.md` is the only detailed `L0-L4` policy owner for this subtree. Existing
admin security, permission, E2E, build, and release requirements remain mandatory when their risk or
delivery conditions apply.

## Accessibility ownership

Shared page-title and breadcrumb behavior follows `docs/ai/page-guardrail-recipes.md` §5.5.
Independent top-level entries must not repeat the page title in a breadcrumb. Keep this rule in
`AppShell`, not in page-specific visibility flags or duplicate content headers.

- Ant Design v6 and its underlying component primitives own standard control roles, keyboard
  behavior, popup and modal focus management, and ordinary live feedback. Feature pages preserve
  those contracts instead of layering parallel ARIA or focus protocols over them.
- Admin pages own visible task language, form labels, icon-only control names, error association,
  and focus movement to a newly rendered error or recovery target when the current focus would
  otherwise be lost or leave the failure undiscoverable.
- Do not add a page-global hidden announcer or duplicate Ant Design's live regions. A custom live
  region must be local to one interaction, convey an outcome that is not already exposed by a
  visible status or focused control, and have a focused regression test demonstrating that gap.
- Use the existing feedback hierarchy: lightweight results use `message`; persistent or
  decision-relevant state is visible in `Alert`, `Result`, field help, or page content. Choose
  confirmation components by the ordinary-row and high-risk/security rules in
  [development rules](docs/ai/development-rules.md#3-engineering-constraints) and the security
  Modal exception in `docs/ai/shoppp-local-rules.md` §6. Do not mirror the same outcome into a
  second screen-reader-only channel.
- Preserve explicit, local focus corrections for validation summaries, conflict recovery, or
  removed triggers when their workflow requires them. Do not turn those exceptions into a generic
  focus manager.
<!-- agent-config:end -->
