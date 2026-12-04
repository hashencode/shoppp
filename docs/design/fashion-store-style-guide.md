# Fashion Store 买家端样式规范

本规范用于公开店铺与装修预览。[本轮 7 项前后对比](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html) · [上一轮对比](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html) · [主题视觉验收规范](storefront-theme-visual-acceptance.md)

| 组件 | 在页面中如何使用 | 验收样例 |
|---|---|---|
| 购物车与价格 | 以服务端最新可售价格显示单价、小计和结账金额。涨价和降价都可直接继续结账。库存不足、商品不可售或配送失效时，显示对应的问题和恢复入口。 | 用带旧价格的购物车重新打开并结账，核对订单快照和托管支付金额。另验库存不足与配送失效同时发生的情况。[商品调价](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#1) |
| 数量与空车 | 加减笔画共用一条水平线，核对中间数字的实际字形。单、双位数都要居中。空车保留主题表头和零金额总计，原清空操作位显示 Your shopping cart is empty. 与 Continue shopping。 | 测量 1、2、12、20 和悬停、键盘焦点状态。商品详情复用同一控件。首次打开空车、清空与移除最后一件后均可返回选购。[数量](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#2) · [空购物车](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#3) |
| 失败重试 | 优先复用主题次级按钮。核对失败初次出现时的边框、圆角、字号和留白，再核对键盘焦点与重试成功后的落点。 | 让库存筛选和商品图预览分别失败。先在未聚焦时观察，再用 Tab、Enter 重试；筛选条件保留，图片可重新打开。[失败重试](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#4) |
| 商品卡与购买区 | 卡片的现价用深色，原价同时使用划线；长名称自然换行。商品页在手机优先呈现名称和现价，768–991 px 的公开商品页将图片和购买信息并排，操作区允许换行。 | 同一衬衫在 767、768、991、992 px 核看主图、标题、现价、选码与加购按钮。[商品首屏](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#05) |
| 结账摘要 | 图片、可回链的商品名、规格、数量作为一组；乘号与数量占同一行。金额沿右边线对齐。配送失败在同一个紧凑提示区说明原因并提供重试，保留已填地址。 | 375 px 放入长名称、两位数量、两个商品；核对金额归属、总额、错误和重试后的报价。[订单摘要](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#09) |
| 页眉与二级导航 | 在徽标和菜单图标之间预留可见间距，两者分别可点击。桌面子菜单在父项下展开，手机子项缩进；箭头随开合转向。商家店名、Logo、菜单和活动文案保持可配置。 | 用长店名和 1、2、12 件商品实测点击位置。检查手机展开、桌面悬停、键盘进入子项、Esc 返回和当前页面标识。[购物袋](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#5) · [二级导航](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#6) |
| 首页装修 | 自定义活动标题给商品图留出空间。Skip to content 由主题外壳提供，正常打开时不占位，键盘进入时可见，Enter 后焦点抵达正文。 | 桌面和手机分别检查公开首页与后台预览。正常打开、按 Tab 和按 Enter 三种状态都要验。[公开页与装修预览](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#7) |
| 键盘焦点 | 使用原生控件和组件既有交互；为筛选与图片预览提供可见焦点。操作导致当前按钮移除或图片切换至不可交互时，焦点回到本区域仍可用的控件。 | 键盘清除筛选、重试库存、切到第 2 张图后立即关闭，继续按 Tab 核对下一目标。[筛选](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#11) · [图库](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#12) |
