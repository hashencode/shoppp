# Fashion Store 买家端样式规范

本规范记录已在公开店铺复验的组件约定，供购物页面与装修预览复用。[前后对比](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html) · [主题视觉验收规范](storefront-theme-visual-acceptance.md)

| 组件 | 在页面中如何使用 | 验收样例 |
|---|---|---|
| 购物车操作 | 结账是主操作。接受新价、清空购物车及返回选购复用主题次级按钮。接受新价放在对应商品的新旧价后，确认失败时在原处显示错误并允许重试。待响应时保留按钮位置与键盘焦点，阻止重复提交。 | 同一衬衫从 $60 调到 $65，核看首次、键盘焦点、请求中、失败和成功恢复结账。[调价按钮](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#04) |
| 数量控件 | 购物车两侧横线使用同一长度和垂直中心；同时核对实际笔画、输入框中心和按钮状态。到下限或上限后，相应操作禁用且有可见差异。 | 同视口比较 1、2、19、20。复验购物车请求中、键盘焦点和商品选购区。[数量控件](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#03) |
| 商品卡与购买区 | 卡片的现价用深色，原价同时使用划线；长名称自然换行。商品页在手机优先呈现名称和现价，768–991 px 的公开商品页将图片和购买信息并排，操作区允许换行。 | 同一衬衫在 767、768、991、992 px 核看主图、标题、现价、选码与加购按钮。[商品首屏](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#05) |
| 结账摘要 | 图片、可回链的商品名、规格、数量作为一组；乘号与数量占同一行。金额沿右边线对齐。配送失败在同一个紧凑提示区说明原因并提供重试，保留已填地址。 | 375 px 放入长名称、两位数量、两个商品；核对金额归属、总额、错误和重试后的报价。[订单摘要](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#09) |
| 页眉与装修 | 店名、Logo、邮箱、导航和活动文案由商家配置。主题为文字提供独立行高，为品牌、导航、操作图标预留各自的位置。桌面自定义活动应为标题保留可读区域，同时核看公开页与编辑器预览。 | 用普通店名、长店名、配置 Logo、二级菜单和深色商品图复拍。360 px 点菜单边缘与购物袋徽标，1440 px 核对邮箱、品牌和首个菜单项。[品牌与导航](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#06) |
| 键盘焦点 | 使用原生控件和组件既有交互；为筛选与图片预览提供可见焦点。操作导致当前按钮移除或图片切换至不可交互时，焦点回到本区域仍可用的控件。 | 键盘清除筛选、重试库存、切到第 2 张图后立即关闭，继续按 Tab 核对下一目标。[筛选](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#11) · [图库](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#12) |
