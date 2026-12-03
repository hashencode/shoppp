# Fashion Store 买家端样式排查与修整结果

2026-12-03 · [打开最终前后对比](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html) · [浏览按问题整理的截图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1.html) · [修整计划](../plans/2026-12-03-1601-fix-fashion-store-visual-audit-plan.md)

基线为 eb0cccf3、Fashion Store 1.4.0、配置版本 5 的本地公开构建。普通场景使用同一装修快照、en-US、USD、两件商品和固定交易响应。长店名与发布菜单另用同版本独立构建，原基线保持可复拍。

确认 14 项问题。最先处理搜索结果和购物袋叠字、购物车数量与调价操作、平板商品首屏。28 个路径的页面宽度检查均正常，叠字和错位是检查文字行框、字形像素和交互状态时发现的。保留原有 27 张基线图；本轮另取 29 张状态和断点图。下列优先级按影响购物判断。

**最终结果**　14 项修整均已复验，首页自定义活动另在编辑器及公开页复拍。70 组同条件前后图可按问题和屏宽切换。调价确认在首次出现、键盘焦点、请求中和失败重试均有对比。下列条目保留原始现场及验收条件，每项附最终结果。

## 优先修整

### 01　搜索结果被挤到输入框右边，两行字印在一起（U4）

375 宽，搜索 sweater，只出现一个结果。Textured 和 sweater 都落在 y=173–194，文字贴到屏幕右边。点击能到商品页。768 和 1440 宽同一结果能排成一行。

**修改位置**　FashionStoreSearchOverlay.vue 的结果列表和页眉图标容器继承的行高。

**验收**　375 宽下结果位于可阅读的独立区域；商品名可完整换行，每行都有独立高度。键盘选择仍进入对应商品，关闭后焦点回到搜索入口。

[手机搜索结果](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/375-search-results.png) · [平板同一结果](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/768-search-results.png)

**修整后**　结果排在输入框下方，文字有独立行高。键盘可进入商品，关闭搜索后焦点回到入口。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#01)

### 02　展开购物袋，两件商品的名字和价格叠印（U4）

375、768、1440 宽均复现。打开有毛衣和衬衫的购物袋，名称换行后的文字落在同一高度，价格又压住商品名下半部。小计和 View cart 可以正常使用。

**修改位置**　FashionStoreMiniCart.vue 的商品名称、数量与金额，及页眉内共享的零行高规则。

**验收**　三种宽度下，长商品名可换行，数量和单价独占可辨的一行；删除、小计、进入购物车和结账仍可用。

[手机购物袋](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/375-bag-open.png)

**修整后**　名称与数量、单价分行，长名称正常换行。删除商品、小计更新和进入购物车均已复验。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#02)

### 03　购物车的加减号高度不一致，数量上下限也难以辨认（U1）

三种视口的减号横线都比加号低约 1 个原图像素。375 宽下，数量 1 与 2 时减号区域像素相同；可用库存 30 时把数量设到组件上限 20，加号依旧启用，点击无变化，也没有发出更新请求。

**修改位置**　FashionStoreQuantityInput.vue 的购物车变体，以及 FashionStoreCartPage.vue 传入的数量边界。

**验收**　按 1 倍图和同倍率局部图检查两条横线共用中心线。1、2、19、20 四种数量下，外观、禁用状态和真实点击结果一致；请求中不能重复提交，键盘聚焦与点击时符号不移位。

[原图像素放大 5 倍](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/quantity-alignment-before-5x.png) · [数量 1](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/component-audit/qty-1-before.png) · [数量 2](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/component-audit/qty-2-before.png) · [数量 20](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/component-audit/qty-20-before.png)

**修整后**　两条横线和数量框共用中心。三种宽度的实测中心差均为 0 px；数量 1、2、19、20 的外观和可用状态一致。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#03)

### 04　调价确认按钮与主题风格不一致，失败提示远离对应商品（U1）

375 宽，第二件衬衫由 $60 调至 $65。首次出现的 Accept new price 使用灰底、深色直角边框及粗下划线，同屏的 Empty cart 使用细边圆角。确认失败提示出现在第一件毛衣上方，重试按钮在衬衫下方，样式与同页操作不一致。键盘重新确认后可以继续结账。

**修改位置**　FashionStoreCartPage.vue 的逐商品调价提示、按钮与错误归属。

**验收**　首先检查首次调价的按钮沿用主题次级操作的字体、边框、圆角与留白，然后重放双商品确认失败。旧价、新价、失败信息和重试在衬衫行内可见；普通、聚焦、提交中和失败态可区分，成功后恢复结账。

[首次出现](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/before/375-repriced.png) · [确认失败](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/before/375-ack-error.png) · [确认中](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shopping/375-price-busy-before.png)

**修整后**　首次确认和重试沿用购物车次级按钮样式。错误跟随调价商品；提交中有状态，失败后可原位按 Enter 重试。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#04)

### 05　平板商品首屏看不到商品名和价格（U3）

同一衬衫，767 宽时标题距页顶 206 px；到 768 宽变成 1360 px，价格为 1487 px。991 宽仍如此。992 宽恢复双栏，标题和价格分别在 252 和 411 px。四张断点图高度都是 1024 px。

**修改位置**　FashionStoreProductPage.vue 的信息顺序与图库在中间断点的占高。

**验收**　375、768、1440 样本首屏能看到主图、名称、现价；767/768 与 991/992 都复测。保留一个主标题，并复验缩略图、键盘放大、选码、加购。

[767 宽](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/767-product-first-screen.png) · [768 宽](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/768-product-first-screen.png) · [991 宽](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/991-product-first-screen.png) · [992 宽](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/992-product-first-screen.png)

**修整后**　768 与 991 px 下，标题均移到 206 px、现价移到 408 px。首屏有主图、名称、价格和可用的选购区。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#05)

## 随后修整

### 06　商家设置较长店名后，文字压到导航和操作图标（U4）

单独发布 Northlight Outfitters & Company 和四项导航的样例。375 宽店名横过搜索、购物袋与菜单图标；1440 宽店名与 Home 菜单文字在水平方向重叠 45.9 px。抽查的三个手机按钮中心仍能操作，两端均能从二级菜单进入商品。

**修改位置**　FashionStoreHeader.vue 的品牌、导航和操作区宽度分配。

**验收**　使用相同长店名、四项菜单与两条子项复拍 375、1440。品牌与控件文字和图标无交叠，按钮可操作；展开和收起子项、进入商品均正常。普通店名同时回归。

[手机长店名](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/375-nav-closed.png) · [桌面长店名](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/1440-nav-bar.png) · [手机二级菜单](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/375-nav-expanded.png)

**修整后**　品牌、导航和操作区各有可用空间；长店名和配置 Logo 均已实测。手机与桌面展开二级菜单都可进入指定商品。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#06)

### 07　桌面页眉把联系邮箱的最后几个字印回开头（U4）

使用基线里的 help@example.test 即可复现。1400 宽时末尾 st 叠到开头，1440 宽时末尾 t 叠到开头；更长邮箱的补充样例也能复现。

**修改位置**　FashionStoreHeader.vue 的联系方式容器宽度、文字行高与换行方式。

**验收**　1400、1440 宽下看清完整邮箱，字符不相交，点击仍打开正确邮件地址；同时看刚开始展示联系方式的断点两侧。

[1400 宽邮箱](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/component-audit/contact-brand-1400-before.png) · [1440 宽邮箱](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/component-audit/contact-brand-1440-before.png)

**修整后**　邮箱字符完整可读，桌面联系区与店名各自排布；保留原邮件链接。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#07)

### 08　购物车已清空，页面却要求买家解决购物车变动（U1）

375 宽，逐个移除两件商品后，小计已经为 $0。页面仍显示可点击的 Empty cart、运费计算，以及 “Checkout is unavailable until cart changes are resolved.” 买家没有任何待处理商品。

**修改位置**　FashionStoreCartPage.vue 的零商品分支、操作和结账状态提示。

**验收**　覆盖初始空车和移除最后一件商品两条路径。页面明确提示购物车为空，提供返回选购入口；隐藏已无作用的清空、报价和调价恢复提示。真正存在价格变更时仍显示对应操作。

[移除最后一件后](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shopping/375-empty-after-removing-before.png) · [直接进入空车](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shopping/375-empty-cart-before.png)

**修整后**　初始空车和移除至空都显示空状态与 Continue shopping。移除最后一件后，键盘可直接从该入口继续选购。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#08)

### 09　手机结账摘要把数量 1 拆到乘号下一行（U2）

375 宽，毛衣名称、规格和数量连续换行，乘号与数量分开。核对两件商品时，读者需要重新判断数量所属行。

**修改位置**　FashionStoreCheckoutPage.vue 的订单摘要商品行、金额列与数量标记。

**验收**　375 宽把“× 1”和两位数量作为整体，与对应名称、规格、金额在同一商品行。长商品名允许换行；小计、运费、应付金额继续对齐，桌面双栏保留。

[手机摘要](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/before/375-summary.png) · [平板摘要](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/before/768-summary.png)

**修整后**　名称、规格、数量与缩略图成为一组；“× 1”和“× 12”完整显示，商品金额、小计与总计右对齐。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#09)

### 10　手机运费失败提示很大，重试远离错误文字（U2）

375 宽，报价失败后大块黄色区域占据结账摘要，恢复操作与错误文字之间有明显空档。报价失败时付款保持禁用，重试可恢复 $5 运费。

**修改位置**　FashionStoreCheckoutPage.vue 的运费错误区和重试操作。

**验收**　375 宽下在同一紧凑区块内读到失败原因并能重试；保持足够的点击范围。请求中避免重复报价，失败时保留地址，重试成功且同意条款后可继续付款。

[报价失败](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/before/375-shipping-error.png) · [报价中](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shopping/375-shipping-busy-before.png)

**修整后**　错误区缩至约 156 px，文字与重试相隔 6 px，按钮仍高 56 px。重试保留加拿大地址，恢复 $5 运费。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#10)

### 11　系列筛选的键盘焦点很难看见，清除或重试后又失去焦点（U4）

375 宽用 Tab 到 Color，下拉框边框仅由 #e4e4e4 变为 #dfdfdf，没有轮廓或阴影。键盘激活 Clear filters 或故障后的 Try again，结果正确更新，焦点均落到页面 body。

**修改位置**　FashionStoreShopPage.vue 的筛选控件及清除、重试操作。

**验收**　仅用键盘能看清当前筛选项。清除和失败重试后，消失按钮的焦点交给仍可操作的本地筛选控件；Blue + M 的商品结果与重试结果保持正确。

[Color 的真实键盘焦点](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/375-collection-color-focus.png) · [无匹配](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/375-collection-no-match.png) · [库存失败](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/768-collection-availability-error.png)

**修整后**　筛选框有 2 px 焦点边框；键盘清除或重试后回到颜色筛选框，Blue + M 仍得到一件商品。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#11)

## 局部细节

### 12　放大图片后切到第二张，再关闭时丢失当前焦点（U3）

手机宽度用键盘打开衬衫第 1 张图，右箭头切到第 2 张后按 Escape，焦点落到 body；再按一次 Tab 才聚焦当前图片。停在第 1 张直接关闭时能回到原按钮。

**修改位置**　FashionStoreProductGallery.vue 的当前图片切换与对话框默认焦点归还。

**验收**　直接关闭仍回到原按钮；切图后关闭直接聚焦当前可见图片的预览按钮。用 Tab 接着浏览，左右切图、缩略图和 Escape 保持有效。

[从第二张返回商品页](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-catalog/375-product-gallery-after-escape.png)

**修整后**　关闭时直接聚焦当前图片。复验了立即关闭、切图完成后关闭、原图直接关闭，下一次 Tab 可接着浏览缩略图。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#12)

### 13　360 宽时购物袋徽标盖到菜单中线的一小段（U4）

购物袋数量为 2 时，菜单中线最左侧 (323.5, 39.3) 命中购物袋徽标。菜单中心和徽标中心分别能打开正确面板。

**修改位置**　FashionStoreHeader.vue 与 FashionStoreMiniCart.vue 的紧凑排列、徽标定位。

**验收**　360 和 375 宽下徽标与菜单线不相交；分别点徽标、菜单边线和中心，打开对应面板。

[360 宽页眉](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/360-header-badge.png)

**修整后**　徽标右沿与菜单线有 6 px 间隔；分别实点徽标、菜单边线和中心，均打开相应面板。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#13)

### 14　桌面二级菜单按钮同时显示两个向下箭头（U4）

在有二级导航的独立配置中，1440 宽的 Travel & Weekend Essentials 旁同时出现空心与实心箭头，展开和收起均可见。

**修改位置**　FashionStoreHeader.vue 中发布菜单的 dropdown-toggle 与其主题样式。

**验收**　关闭和展开时各显示一个方向指示，菜单仍可操作；复验手机子菜单。

[桌面二级菜单](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/round1-shell/1440-nav-expanded.png)

**修整后**　展开和收起均只显示一个方向指示；菜单仍能正常进入目标页。[查看同状态前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#14)

## 首轮排查的覆盖与边界

| 区域 | 已核 | 尚未覆盖或只检查了部分状态 |
|---|---|---|
| 首页与共用页眉 | 核看三种主宽度；搜索、购物袋、页脚、空菜单、长店名和真实二级菜单。桌面用键盘将活动从第 1 张切到第 2 张。 | 首页首张活动标题末端落到深色沙发上，保留为图文搭配观察；没有对背景图片做逐字对比度定量。编辑器预览尚未复核。 |
| 系列与详情 | Blue + M 筛到一件毛衣，无结果、清除、库存失败及重试；检查衬衫颜色尺码与缺货禁用、图库切图和关闭、断点两侧。样例卡片的现价与划线价可区分。 | 未逐商品逐变体走同一流程；未拍各系统原生下拉弹出的选项。 |
| 购物车和结账 | 双商品，到上下限、增减及等待态、调价失败和键盘重试；长商品名加两位数量、两件移除至空。加拿大地址、报价中、失败、重试、同意条款。375、768、1440 均抵达本地托管付款测试页，应付 $259。 | 验证使用固定接口响应。没有真实扣款、支付回调、已付款订单详情或登录态订单；没有估算转化损失。 |
| 政策和其他公开路径 | 本地构建的 28 个页面各在 375、768、1440 宽访问一次。84 次均返回 200，均有一个可见主标题，未见整页水平溢出。6 个政策页均可达；另看了手机条款页及首页页脚。 | 关于、账户占位、联系、FAQ、杂志、愿望单、订单入口、结账返回页等只做结构检查；其余商品与商店列表变体没有逐状态深查。 |
| 设备与输入 | Chrome 158，1 倍像素比，英文美元；鼠标、真实 Tab / Enter / Escape 按键，以及窄屏按钮的模拟触控。四处局部对比度规则抽检；系列有 3 项自动工具不能判定。 | 真机触屏、iOS Safari、其他语言、屏幕阅读器，以及不同商家的全部装修组合未覆盖。 |

**首页装修复核**　使用同一张沙发图及同一标题，在真实编辑器预览与公开店铺复拍；1024 与 1440 px 的标题词框与不透明主图遮叠均降至 0%，390 px 保留原布局。[查看两端前后图](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/compare.html#hero) · [原始首屏](../../.artifacts/screenshots/2026-12-03-fashion-store-style-audit/before/1440-home.png)

**复拍条件**　前三档屏幕为 375 × 812、768 × 1024、1440 × 1000，按原图的商品、配置、接口状态、滚动位置和像素比例复拍。涉及限值时比较 1／2／19／20，涉及平板时补拍 767／768／991／992；同宽、同状态并排展示。

**逐项数据**　[页面与视口逐项结果](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/round1-browser-routes.json) · [购物与报价状态](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/round1-shopping.json) · [导航与交易复核](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/round1-lead-verification.json) · [系列与商品测量](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/round1-catalog.json) · [页眉与政策页](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/round1-shell.json) · [独立装修样例](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/round1-nav.json) · [数量和邮箱局部测量](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/component-audit-detail.json)

## 最终验证

- 调价从 $60 变为 $65，失败时衬衫行内显示错误，允许原位键盘重试。购物车清空后移除误导性的 “Checkout is unavailable until cart changes are resolved.”，保留 “Your shopping cart is empty.” 和 Continue shopping。请求中的 “Accepting price…” 告知买家正在提交。三种主宽度均使用固定加拿大地址和 $5 运费抵达 $259 托管测试付款页。
- 28 个公开页面各在 375、768、1440 px 检查一次，84 次访问均返回 200、各有一个可见主标题、无整页水平溢出。交互与逐组件细检范围见各条记录。未部署到生产或做真实扣款。
- 14 个相关 Playwright 用例通过，包括调价失败重试、真实商品回链、图库切图归焦、六档商品首屏及模拟支付返回。店面 410 个单测通过，其中 3 个配置发现用例使用统一 Playwright 依赖的隔离目录复核。全仓 TypeScript 检查及源码 ESLint 和 import boundaries 通过。默认 ESLint 扫描会读入未纳管的临时构建包，源码检查排除了这些产物。
- 根工具套件在当前代码与修改前版本均复现 5 项失败，分别涉及后台路由权限矩阵、后台开发启动命令和 3 项 CI 文档或工作流断言。两处模板导入测试使用其测试夹具要求的 Git 初始分支 master。

[购物车交互与像素](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/cart-final-after.json) · [结账与报价](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/checkout-final-after.json) · [系列与图库](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/catalog-final-after.json) · [页眉与导航](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/shell-final-acceptance.json) · [装修预览与公开页](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/hero-final-after.json) · [84 次路由结构检查](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/final-browser-routes.json) · [正式浏览器回归](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/final-official.log) · [修改前根工具测试](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/baseline-tools.log) · [修整后根工具测试](../../.artifacts/qa/2026-12-03-fashion-store-style-audit/working-tools.log)
