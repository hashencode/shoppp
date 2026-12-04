---
title: Fashion Store 对照 Crafto 的购物界面修整
date: 2026-12-04
type: fix
execution: code
status: completed
---

# Fashion Store 对照 Crafto 的购物界面修整

**执行检查点**　七个界面项目已完成。修改前基线为 `e30a4058`。用相同的商品、店铺配置、屏宽和输入方式复拍，交付 33 组修改前后截图，另列 8 组当前店铺与在线原站的对照。本次独立修正调整了上一轮的空车内容摆放、重试按钮及二级导航样式。[打开全部截图](../../.artifacts/screenshots/2026-12-04-crafto-alignment/compare.html) · [主题规范](../design/fashion-store-style-guide.md) · [上一轮验收](2026-12-04-fix-fashion-store-cart-and-navigation.md)

| 项目 | 改动与实测 |
|---|---|
| 购物袋 | 页眉空袋隐藏数量；非零数字贴在袋口。实测 0、2、12、125，三个数字时徽标与手机菜单图标相距约 25 px。 |
| 空购物车 | 提示和继续购物链接在商品栏居中。有商品时沿用操作列。375、768、1440 px 下，提示和按钮分别与商品栏中心相差不到 1 px。删除最后一件后可以按 Enter 返回商品列表。 |
| 库存重试 | 失败提示使用蓝色下划线文字按钮。普通、悬停与键盘状态均检查，白底文字对比度为 7.14:1。375 与 768 px 下按 Enter 恢复筛选结果。 |
| 图片预览 | 错误原先显示在推荐商品之后，键盘焦点会跳至页尾。提示和重试现位于商品图库下方。去掉提示的黑框，按 Enter 重试后大图覆盖视口，Esc 将焦点交回图库。 |
| 二级导航 | 参照两个原站的 Pages 文字子菜单。桌面为白底、细箭头和 16 px 子项，手机缩进显示层级。另验悬停进入面板、当前链接、键盘焦点及父子链接导航。 |
| 商品列表 | 公开列表的筛选已移到顶部，但原代码仍为不存在的侧栏预留位置。1440 px 下首张商品图左缘从 361 px 回到 101 px，单图宽从 222 px 增至 287 px，与原站无侧栏版一致。 |
| 商品详情 | 对照 Fashion 原站的同款灯芯绒衬衫，在桌面将既有品牌名放回标题上方。375 px 下标题和售价仍先于图库出现。 |

## 原站取舍

首页的沙发轮播对照 Decor，商家活动标题和店名取自装修配置。商品详情沿用 Fashion 的图库与信息双栏，结账保留地址表单和订单摘要。原站购物车使用固定示例商品，因此空车、实时库存重试和图片预览失败均以店铺实际流程验收。两套原站均在浏览器打开，截图仅在取景时隐藏演示站的 Cookie 浮层。[Crafto Fashion Store](https://craftohtml.themezaa.com/demo-fashion-store.html) · [Crafto Decor Store](https://craftohtml.themezaa.com/demo-decor-store.html) · [Fashion 无侧栏列表](https://craftohtml.themezaa.com/demo-fashion-store-no-sidebar.html)

浏览器验收使用 Chrome 158 与本地公开构建。商家二级菜单另有含长店名和子项的固定配置。图库触发器、错误提示与重试沿用既有文案，保留明确的恢复操作。
