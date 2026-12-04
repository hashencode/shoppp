# Fashion Store 买家端样式规范

本规范用于公开店铺与装修预览。[当前主题与 Crafto 原站对照](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html) · [购物逻辑与装修预览验收](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html) · [主题视觉验收规范](storefront-theme-visual-acceptance.md)

| 组件 | 在页面中如何使用 | 验收样例 |
|---|---|---|
| 购物车与价格 | 以服务端最新可售价格显示单价、小计和结账金额。涨价和降价都可直接继续结账。库存不足、商品不可售或配送失效时，显示对应的问题和恢复入口。 | 用带旧价格的购物车重新打开并结账，核对订单快照和托管支付金额。另验库存不足与配送失效同时发生的情况。[商品调价](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#1) |
| 数量与空车 | 加减笔画与中间数字使用同一中心线。空车保留表头和零金额总计，在商品列表栏内居中显示 Your shopping cart is empty. 和 Continue shopping。 | 在手机、平板和桌面测量 1、2、12、20 的字形。核对首次打开与删除最后一件后的中心线和焦点。[数字](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#2) · [空购物车](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#empty) |
| 失败重试 | 库存筛选和图片预览的恢复操作使用蓝色下划线文字按钮。图库错误随主图显示，保留键盘焦点标记。 | 初次失败、悬停、键盘焦点和 Enter 各验一次。重试成功后筛选条件保留，大图可打开，Esc 后回到图库。[库存](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#retry) · [图片预览](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#image) |
| 商品卡与购买区 | 有侧栏时商品区分栏，无侧栏时商品铺满整行。商品现价用深色，原价用划线。桌面有品牌时排在商品名上方；手机首屏优先呈现商品名和价格，768–991 px 的主图与选购信息并排。 | 核对第一张商品图与顶部筛选的左边线；用同款商品对照桌面品牌与标题，并复验手机首屏。[商品排列](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#grid) · [商品信息](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#brand) |
| 商品规格 | 纯色色样用正方形，带文字的规格用等高、随文字加宽的矩形。文字规格使用页面底色、浅色细边和小圆角。短线表示已选，键盘轮廓只在聚焦时出现。 | 在同一购买区对照未选、选中和缺货的尺码，检查真实色样、单值和长规格。再用方向键切换并核对加入购物车的变体。[手机与桌面规格](../../.artifacts/screenshots/2026-12-05-shopper-corrections/index.html#Q01) |
| 目录筛选 | 手机从工具栏打开全屏筛选，桌面打开侧面板。在面板内选择颜色和尺码，底部显示将要查看的商品数。应用后返回列表；关闭时放弃本次选择。排序单独操作。 | 同一组条件分别走完应用和取消，再清除一个条件。核对面板件数、列表件数、原有排序和键盘焦点。[筛选过程](../../.artifacts/screenshots/2026-12-05-shopper-corrections/index.html#Q02) |
| 结账摘要 | 图片、可回链的商品名、规格、数量作为一组；乘号与数量占同一行。金额沿右边线对齐。配送失败在同一个紧凑提示区说明原因并提供重试，保留已填地址。 | 375 px 放入长名称、两位数量、两个商品；核对金额归属、总额、错误和重试后的报价。[订单摘要](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#09) |
| 页眉与二级导航 | 数量为零时仅显示购物袋；有商品时数字贴在袋口，和菜单保持独立点击区域。桌面子菜单为白底文字列表，手机以缩进表达层级。鼠标悬停和当前页使用实线，键盘焦点使用点线。 | 用长店名核对空袋、一位至三位数的徽标，以及展开、悬停、进入子项和 Esc 返回。[购物袋](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#badge) · [二级导航](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html#nav) |
| 首页装修 | 自定义活动标题给商品图留出空间。Skip to content 由主题外壳提供，正常打开时不占位，键盘进入时可见，Enter 后焦点抵达正文。 | 桌面和手机分别检查公开首页与后台预览。正常打开、按 Tab 和按 Enter 三种状态都要验。[公开页与装修预览](../../.artifacts/screenshots/2026-12-04-fashion-store-followup/compare.html#7) |
| 键盘焦点 | 使用原生控件和组件既有交互；为筛选与图片预览提供可见焦点。操作导致当前按钮移除或图片切换至不可交互时，焦点回到本区域仍可用的控件。 | 键盘清除筛选、重试库存、切到第 2 张图后立即关闭，继续按 Tab 核对下一目标。[筛选](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#11) · [图库](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#12) |
| 页眉联系信息 | 店铺客服邮箱和电话放在联系页与页脚。录入联系方式后，宽屏导航仍为品牌、菜单与购物操作留出空间。 | 配置客服邮箱后，在 1440 px 核对导航和页脚，并在联系页打开邮箱链接。[页眉对照](../../.artifacts/screenshots/2026-12-04-storefront-status-and-campaign/compare.html#header) |
| 付款与订单状态 | 单一状态居中，先给结果，再给订单号或简短原因，最后给可用操作。手机两侧各留 20 px，正文距操作 24 px，操作至少高 44 px。订单明细按行左对齐，商品规格与数量同组，金额保留完整。 | 在 320、375 和 430 px 检查断行。分别打开成功回执、失效链接及服务暂时异常的订单，验证查看订单、联系客服和重试恢复。[付款回执](../../.artifacts/screenshots/2026-12-04-storefront-status-and-campaign/compare.html#receipt) · [订单](../../.artifacts/screenshots/2026-12-04-storefront-status-and-campaign/compare.html#order) |
| 首页轮播入口 | 调整手机轮播高度时，先收紧主图周围的留白。下一张按钮和缩略图沿用原尺寸、裁切和贴底位置。每张幻灯片单独设置按钮文字和目标。单品推广直达商品，专题推广可在 1.5 及以上版本选择已发布的站内活动页。 | 在后台保存并重载，再在桌面和手机实点两个按钮，核对落地页的商品名或活动标题。[三版轮播对照](../../.artifacts/screenshots/2026-12-05-shopper-corrections/index.html#Q03) · [后台配置与落地页](../../.artifacts/screenshots/2026-12-04-storefront-status-and-campaign/compare.html#hero) |

付款与订单页面参考 Apple 对文字层级和相关内容分组的处理。表中的尺寸取自本主题的实际排版。[Apple Typography](https://developer.apple.com/design/human-interface-guidelines/typography) · [Apple Layout](https://developer.apple.com/design/human-interface-guidelines/layout)
