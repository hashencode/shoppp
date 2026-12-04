# Fashion Store 买家端样式规范

本规范用于公开店铺与装修预览。[当前主题与 Crafto 原站对照](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html) · [购物逻辑与装修预览验收](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html) · [主题视觉验收规范](storefront-theme-visual-acceptance.md)

| 组件 | 在页面中如何使用 | 验收样例 |
|---|---|---|
| 购物车与价格 | 以服务端最新可售价格显示单价、小计和结账金额。涨价和降价都可直接继续结账。库存不足、商品不可售或配送失效时，显示对应的问题和恢复入口。 | 用带旧价格的购物车重新打开并结账，核对订单快照和托管支付金额。另验库存不足与配送失效同时发生的情况。[商品调价](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#1) |
| 数量与空车 | 加减笔画与中间数字使用同一中心线。空车保留表头和零金额总计，在商品列表栏内居中显示 Your shopping cart is empty. 和 Continue shopping。 | 在手机、平板和桌面测量 1、2、12、20 的字形。核对首次打开与删除最后一件后的中心线和焦点。[数字](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#2) · [空购物车](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#empty) |
| 失败重试 | 库存筛选和图片预览的恢复操作使用蓝色下划线文字按钮。图库错误随主图显示，保留键盘焦点标记。 | 初次失败、悬停、键盘焦点和 Enter 各验一次。重试成功后筛选条件保留，大图可打开，Esc 后回到图库。[库存](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#retry) · [图片预览](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#image) |
| 商品卡与购买区 | 有侧栏时商品区分栏，无侧栏时商品铺满整行。商品现价用深色，原价用划线。桌面有品牌时排在商品名上方；手机首屏优先呈现商品名和价格，768–991 px 的主图与选购信息并排。 | 核对第一张商品图与顶部筛选的左边线；用同款商品对照桌面品牌与标题，并复验手机首屏。[商品排列](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#grid) · [商品信息](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#brand) |
| 结账摘要 | 图片、可回链的商品名、规格、数量作为一组；乘号与数量占同一行。金额沿右边线对齐。配送失败在同一个紧凑提示区说明原因并提供重试，保留已填地址。 | 375 px 放入长名称、两位数量、两个商品；核对金额归属、总额、错误和重试后的报价。[订单摘要](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#09) |
| 页眉与二级导航 | 数量为零时仅显示购物袋；有商品时数字贴在袋口，和菜单保持独立点击区域。桌面子菜单为白底文字列表，手机以缩进表达层级。鼠标悬停和当前页使用实线，键盘焦点使用点线。 | 用长店名核对空袋、一位至三位数的徽标，以及展开、悬停、进入子项和 Esc 返回。[购物袋](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#badge) · [二级导航](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#nav) |
| 首页装修 | 自定义活动标题给商品图留出空间。Skip to content 由主题外壳提供，正常打开时不占位，键盘进入时可见，Enter 后焦点抵达正文。 | 桌面和手机分别检查公开首页与后台预览。正常打开、按 Tab 和按 Enter 三种状态都要验。[公开页与装修预览](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#7) |
| 键盘焦点 | 使用原生控件和组件既有交互；为筛选与图片预览提供可见焦点。操作导致当前按钮移除或图片切换至不可交互时，焦点回到本区域仍可用的控件。 | 键盘清除筛选、重试库存、切到第 2 张图后立即关闭，继续按 Tab 核对下一目标。[筛选](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#11) · [图库](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#12) |
