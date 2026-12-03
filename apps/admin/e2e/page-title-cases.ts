type TitleCase = {
  route: string
  destination?: string
  heading: [english: string, chinese: string]
  breadcrumb?: [english: string, chinese: string]
  menu?: boolean
}

// The browser suite opens every destination. Each route may have distinct rendered states.
export const pageTitleCases: TitleCase[] = [
  { route: '/audit', heading: ['Activity log', '操作记录'], menu: true },
  { route: '/access/users', heading: ['Staff', '员工'], menu: true },
  {
    route: '/access/users/:id',
    destination: '/access/users/title-user',
    heading: ['Staff details', '员工详情'],
  },
  {
    route: '/access/roles/:id',
    destination: '/access/roles/title-role',
    heading: ['Role details', '角色详情'],
  },
  {
    route: '/orders/:reference',
    destination: '/orders/ORD-TITLE',
    heading: ['ORD-TITLE', 'ORD-TITLE'],
    breadcrumb: ['Order details', '订单详情'],
  },
  { route: '/content/pages', heading: ['Pages', '页面'], menu: true },
  { route: '/content/articles', heading: ['Articles', '文章'], menu: true },
  {
    route: '/content/pages/form',
    destination: '/content/pages/form?mode=add',
    heading: ['New Page', '新建页面'],
    breadcrumb: ['Page form', '页面表单'],
  },
  {
    route: '/content/articles/form',
    destination: '/content/articles/form?mode=add',
    heading: ['New Article', '新建文章'],
    breadcrumb: ['Article form', '文章表单'],
  },
  {
    route: '/catalog/products/form',
    destination: '/catalog/products/form?mode=add',
    heading: ['New product', '新建商品'],
    breadcrumb: ['Product form', '商品表单'],
  },
  {
    route: '/catalog/collections/form',
    destination: '/catalog/collections/form?mode=add',
    heading: ['New collection', '新建商品系列'],
    breadcrumb: ['Collection form', '商品系列表单'],
  },
  {
    route: '/settings/policies/form',
    destination: '/settings/policies/form?mode=add',
    heading: ['New policy', '新建政策'],
    breadcrumb: ['Policy form', '政策表单'],
  },
  {
    route: '/storefront/editor/:draftId',
    destination: '/storefront/editor/draft-editor',
    heading: ['Storefront design', '店面装修'],
  },
]
