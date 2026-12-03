# 认证页面恢复原版

2026-12-02 用户决定沿用登录、找回密码、重置密码和邀请激活的原页面，撤回本轮重做。首页摘要、独立开店指南及活动产品计划的执行顺序不变。

## 改动范围

- 四个认证页面恢复到 `7e81acc2` 的源码，逐文件字节比对一致：原居中卡片、表单尺寸、提示及错误处理。
- 删除仅供本轮重做使用的 `auth-page-layout.tsx`，源码中没有剩余引用。
- 仅恢复译文表中的认证词条区段；首页、指南、编辑器等并行改动保留。
- 保留认证上下文中已验证的两项修复及现有端到端回归：登录提交期间保留输入；激活完成后会话读取失败仍保留成功状态。
- 同步认证页版式规则和所属计划的认证页目标；既有截图保留为历史证据。

## 验证

采用 L2：使用现有认证、路由守卫与国际化测试，不为回退布局新增重复测试。

- `NODE_OPTIONS=--no-experimental-webstorage bun run test src/pages/auth/login-page.test.tsx src/pages/auth/password-reset-pages.test.tsx src/routes/auth-route-guards.test.tsx src/shared/contexts/i18n-context.test.tsx`：34/34 通过。启动参数处理当前 Node 26 原生存储遮蔽 jsdom 的已知环境问题。
- `bun run typecheck`：通过。
- 四个认证页面和 `translations.ts` 的定向 ESLint：通过；`git diff --check`：通过。
- `scaffold-smoke.spec.ts`：3/3 通过。默认 Playwright 浏览器版本缺失，使用忽略目录内的临时配置，显式选择已安装的 Chromium headless shell 1228；未修改正式测试配置。
- 四页桌面与 390px 窄屏实际渲染已检查。恢复的找回密码页显示「普通后台用户可以通过邮箱获取一次性重置链接」，重置页撤回新增的「重新获取重置链接」入口。以上按用户明确要求恢复旧版；未新增说明文案。
- 本机 API 的会话读取返回 500，登录页截图保留了该错误状态；登录与激活流程由现有受控接口端到端测试验证。本次没有修复或更改后端配置。
- 首页、指南、认证上下文和产品主指针与操作前摘要比对一致。

临时日志及备份在 `.artifacts/qa/2026-12-02-auth-revert/`；截图在 `.artifacts/screenshots/2026-12-02-auth-revert/`，均由 `/.artifacts/` 忽略。
