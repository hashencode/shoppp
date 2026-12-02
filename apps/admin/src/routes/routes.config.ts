// Shoppp menus and route permissions follow the commerce modules.
import {
  DatabaseOutlined,
  ExclamationCircleOutlined,
  FormOutlined,
  FileTextOutlined,
  ReloadOutlined,
  ShoppingCartOutlined,
  ShoppingOutlined,
  HomeOutlined,
  AuditOutlined,
  SafetyCertificateOutlined,
  SettingOutlined,
  SkinOutlined,
  GlobalOutlined,
  TeamOutlined,
  KeyOutlined,
  SmileOutlined,
  IdcardOutlined,
  FileProtectOutlined,
} from '@ant-design/icons'
import { createElement, type ReactNode } from 'react'
import { type PermissionKey } from '../infrastructure/auth/permissions'
import { lazyPage } from '../shared/components/lazy-page.tsx'

export type TemplateRoute = {
  key: string
  path: string
  title: string
  icon: ReactNode
  permission: PermissionKey | null
  inMenu: boolean
  menuVisibility?: 'always' | 'dev-only'
  menuMode?: 'standalone' | 'grouped'
  menuGroup?: string
  menuTitle?: string
  breadcrumb?: string[]
  component: () => ReactNode
}

const commerceRoutes: TemplateRoute[] = [
  {
    key: 'commerce-dashboard',
    path: '/dashboard',
    title: 'Home',
    icon: createElement(HomeOutlined),
    permission: 'reporting.read',
    inMenu: true,
    menuMode: 'standalone',
    breadcrumb: ['Home'],
    component: () =>
      lazyPage(() =>
        import('../pages/dashboard/dashboard-page').then((m) => ({
          default: m.DashboardPage,
        }))
      ),
  },
  {
    key: 'setup-guide',
    path: '/welcome',
    title: 'Store setup guide',
    icon: createElement(SmileOutlined),
    permission: null,
    inMenu: false,
    component: () =>
      lazyPage(() =>
        import('../pages/home/welcome-page').then((m) => ({ default: m.WelcomePage }))
      ),
  },
  {
    key: 'orders',
    path: '/orders',
    title: 'Orders',
    icon: createElement(ShoppingCartOutlined),
    permission: 'orders.read',
    inMenu: true,
    menuGroup: 'Orders',
    breadcrumb: ['Orders'],
    component: () =>
      lazyPage(() =>
        import('../pages/orders/order-list-page').then((m) => ({
          default: m.OrderListPage,
        }))
      ),
  },
  {
    key: 'order-detail',
    path: '/orders/:reference',
    title: 'Order details',
    icon: createElement(ShoppingCartOutlined),
    permission: 'orders.read',
    inMenu: false,
    breadcrumb: ['Orders', 'Order details'],
    component: () =>
      lazyPage(() =>
        import('../pages/orders/order-detail').then((m) => ({
          default: m.OrderDetailPage,
        }))
      ),
  },
  {
    key: 'fulfillment',
    path: '/fulfillment',
    title: 'Order fulfillment',
    icon: createElement(ShoppingCartOutlined),
    permission: 'orders.fulfill',
    inMenu: true,
    menuGroup: 'Orders',
    breadcrumb: ['Orders', 'Order fulfillment'],
    component: () =>
      lazyPage(() =>
        import('../pages/fulfillment/fulfillment-page').then((m) => ({
          default: m.FulfillmentPage,
        }))
      ),
  },
  {
    key: 'catalog-products',
    path: '/catalog/products',
    title: 'Products',
    icon: createElement(ShoppingOutlined),
    permission: 'catalog.read',
    inMenu: true,
    menuGroup: 'Products',
    breadcrumb: ['Products'],
    component: () =>
      lazyPage(() =>
        import('../pages/catalog/catalog-list-page').then((m) => ({
          default: m.CatalogListPage,
        }))
      ),
  },
  {
    key: 'catalog-product-form',
    path: '/catalog/products/form',
    title: 'Product form',
    icon: createElement(FormOutlined),
    permission: 'catalog.read',
    inMenu: false,
    breadcrumb: ['Products', 'Product form'],
    component: () =>
      lazyPage(() =>
        import('../pages/catalog/catalog-form-page').then((m) => ({
          default: m.CatalogFormPage,
        }))
      ),
  },
  {
    key: 'catalog-collections',
    path: '/catalog/collections',
    title: 'Product collections',
    icon: createElement(ShoppingOutlined),
    permission: 'catalog.read',
    inMenu: true,
    menuGroup: 'Products',
    breadcrumb: ['Products', 'Product collections'],
    component: () =>
      lazyPage(() =>
        import('../pages/catalog/collection-list-page').then((m) => ({
          default: m.CollectionListPage,
        }))
      ),
  },
  {
    key: 'catalog-collection-form',
    path: '/catalog/collections/form',
    title: 'Collection form',
    icon: createElement(FormOutlined),
    permission: 'catalog.read',
    inMenu: false,
    breadcrumb: ['Products', 'Product collections', 'Collection form'],
    component: () =>
      lazyPage(() =>
        import('../pages/catalog/collection-form-page').then((m) => ({
          default: m.CollectionFormPage,
        }))
      ),
  },
  {
    key: 'inventory',
    path: '/inventory',
    title: 'Inventory',
    icon: createElement(DatabaseOutlined),
    permission: 'inventory.read',
    inMenu: true,
    menuGroup: 'Products',
    breadcrumb: ['Products', 'Inventory'],
    component: () =>
      lazyPage(() =>
        import('../pages/inventory/inventory-page').then((m) => ({
          default: m.InventoryPage,
        }))
      ),
  },
  {
    key: 'catalog-reviews',
    path: '/catalog/reviews',
    title: 'Reviews',
    icon: createElement(AuditOutlined),
    permission: 'reviews.moderate',
    inMenu: true,
    menuGroup: 'Products',
    breadcrumb: ['Products', 'Reviews'],
    component: () =>
      lazyPage(() =>
        import('../pages/catalog/review-moderation-page').then((m) => ({
          default: m.ReviewModerationPage,
        }))
      ),
  },
  {
    key: 'content-pages',
    path: '/content/pages',
    title: 'Pages',
    icon: createElement(FileTextOutlined),
    permission: 'content.read',
    inMenu: true,
    menuGroup: 'Content',
    breadcrumb: ['Content', 'Pages'],
    component: () =>
      lazyPage(() =>
        import('../pages/content/content-list-page').then((m) => ({
          default: m.ContentPagesListPage,
        }))
      ),
  },
  {
    key: 'content-page-form',
    path: '/content/pages/form',
    title: 'Page form',
    icon: createElement(FormOutlined),
    permission: 'content.read',
    inMenu: false,
    breadcrumb: ['Content', 'Pages', 'Page form'],
    component: () =>
      lazyPage(() =>
        import('../pages/content/page-editor-page').then((m) => ({ default: m.PageEditorPage }))
      ),
  },
  {
    key: 'content-articles',
    path: '/content/articles',
    title: 'Articles',
    icon: createElement(FileTextOutlined),
    permission: 'content.read',
    inMenu: true,
    menuGroup: 'Content',
    breadcrumb: ['Content', 'Articles'],
    component: () =>
      lazyPage(() =>
        import('../pages/content/content-list-page').then((m) => ({
          default: m.ContentArticlesListPage,
        }))
      ),
  },
  {
    key: 'content-article-form',
    path: '/content/articles/form',
    title: 'Article form',
    icon: createElement(FormOutlined),
    permission: 'content.read',
    inMenu: false,
    breadcrumb: ['Content', 'Articles', 'Article form'],
    component: () =>
      lazyPage(() =>
        import('../pages/content/article-editor-page').then((m) => ({
          default: m.ArticleEditorPage,
        }))
      ),
  },
  {
    key: 'storefront-themes',
    path: '/storefront/themes',
    title: 'Store design',
    icon: createElement(SkinOutlined),
    permission: 'themes.read',
    inMenu: true,
    menuGroup: 'Online store',
    breadcrumb: ['Online store', 'Store design'],
    component: () =>
      lazyPage(() =>
        import('../pages/storefront/themes-page').then((m) => ({
          default: m.ThemesPage,
        }))
      ),
  },
  {
    key: 'storefront-theme-editor',
    path: '/storefront/themes/:draftId',
    title: 'Theme editor',
    icon: createElement(SkinOutlined),
    permission: 'themes.read',
    inMenu: false,
    breadcrumb: ['Online store', 'Store design', 'Theme editor'],
    component: () =>
      lazyPage(() =>
        import('../pages/storefront/theme-editor-page').then((m) => ({
          default: m.ThemeEditorPage,
        }))
      ),
  },
  {
    key: 'storefront-navigation',
    path: '/storefront/navigation',
    title: 'Navigation menus',
    icon: createElement(GlobalOutlined),
    permission: 'navigation.read',
    inMenu: true,
    menuGroup: 'Online store',
    breadcrumb: ['Online store', 'Navigation menus'],
    component: () =>
      lazyPage(() =>
        import('../pages/storefront/navigation-page').then((m) => ({
          default: m.NavigationPage,
        }))
      ),
  },
  {
    key: 'order-report',
    path: '/reports/orders',
    title: 'Revenue report',
    icon: createElement(FileTextOutlined),
    permission: 'reporting.read',
    inMenu: true,
    menuGroup: 'Analytics',
    breadcrumb: ['Analytics', 'Revenue report'],
    component: () =>
      lazyPage(() =>
        import('../pages/reports/order-report-page').then((m) => ({
          default: m.OrderReportPage,
        }))
      ),
  },
  {
    key: 'store-identity',
    path: '/settings/identity',
    title: 'Store details',
    icon: createElement(IdcardOutlined),
    permission: 'identity.read',
    inMenu: true,
    menuGroup: 'Settings',
    breadcrumb: ['Settings', 'Store details'],
    component: () =>
      lazyPage(() =>
        import('../pages/settings/store-identity-page').then((m) => ({
          default: m.StoreIdentityPage,
        }))
      ),
  },
  {
    key: 'contact-settings',
    path: '/settings/contact',
    title: 'Contact information',
    icon: createElement(SettingOutlined),
    permission: 'settings.read',
    inMenu: true,
    menuGroup: 'Settings',
    breadcrumb: ['Settings', 'Contact information'],
    component: () =>
      lazyPage(() =>
        import('../pages/settings/contact-settings-page').then((m) => ({
          default: m.ContactSettingsPage,
        }))
      ),
  },
  {
    key: 'launch-settings',
    path: '/settings/launch',
    title: 'Business settings',
    icon: createElement(SettingOutlined),
    permission: 'settings.read',
    inMenu: true,
    menuGroup: 'Settings',
    breadcrumb: ['Settings', 'Business settings'],
    component: () =>
      lazyPage(() =>
        import('../pages/settings/launch-settings-page').then((m) => ({
          default: m.LaunchSettingsPage,
        }))
      ),
  },
  {
    key: 'shipping-settings',
    path: '/settings/shipping',
    title: 'Shipping',
    icon: createElement(GlobalOutlined),
    permission: 'settings.read',
    inMenu: true,
    menuGroup: 'Settings',
    breadcrumb: ['Settings', 'Shipping'],
    component: () =>
      lazyPage(() =>
        import('../pages/settings/shipping-settings-page').then((m) => ({
          default: m.ShippingSettingsPage,
        }))
      ),
  },
  {
    key: 'policies',
    path: '/settings/policies',
    title: 'Policies',
    icon: createElement(FileProtectOutlined),
    permission: 'policies.read',
    inMenu: true,
    menuGroup: 'Settings',
    breadcrumb: ['Settings', 'Policies'],
    component: () =>
      lazyPage(() =>
        import('../pages/settings/policies-page').then((m) => ({
          default: m.PoliciesPage,
        }))
      ),
  },
  {
    key: 'policy-form',
    path: '/settings/policies/form',
    title: 'Policy form',
    icon: createElement(FileProtectOutlined),
    permission: 'policies.read',
    inMenu: false,
    breadcrumb: ['Settings', 'Policies', 'Policy form'],
    component: () =>
      lazyPage(() =>
        import('../pages/settings/policy-form-page').then((m) => ({
          default: m.PolicyFormPage,
        }))
      ),
  },
  {
    key: 'iam-users',
    path: '/access/users',
    title: 'Staff',
    icon: createElement(TeamOutlined),
    permission: 'iam.users.read',
    inMenu: true,
    menuGroup: 'Staff and system',
    breadcrumb: ['Staff and system', 'Staff'],
    component: () =>
      lazyPage(() => import('../pages/iam/users-page').then((m) => ({ default: m.UsersPage }))),
  },
  {
    key: 'iam-user-detail',
    path: '/access/users/:id',
    title: 'Staff details',
    icon: createElement(TeamOutlined),
    permission: 'iam.users.read',
    inMenu: false,
    breadcrumb: ['Staff and system', 'Staff', 'Staff details'],
    component: () =>
      lazyPage(() =>
        import('../pages/iam/user-detail-page').then((m) => ({ default: m.UserDetailPage }))
      ),
  },
  {
    key: 'iam-roles',
    path: '/access/roles',
    title: 'Roles and permissions',
    icon: createElement(KeyOutlined),
    permission: 'iam.roles.read',
    inMenu: true,
    menuGroup: 'Staff and system',
    breadcrumb: ['Staff and system', 'Roles and permissions'],
    component: () =>
      lazyPage(() => import('../pages/iam/roles-page').then((m) => ({ default: m.RolesPage }))),
  },
  {
    key: 'iam-role-detail',
    path: '/access/roles/:id',
    title: 'Role details',
    icon: createElement(KeyOutlined),
    permission: 'iam.roles.read',
    inMenu: false,
    breadcrumb: ['Staff and system', 'Roles and permissions', 'Role details'],
    component: () =>
      lazyPage(() =>
        import('../pages/iam/role-detail-page').then((m) => ({ default: m.RoleDetailPage }))
      ),
  },
  {
    key: 'privacy',
    path: '/privacy',
    title: 'Privacy requests',
    icon: createElement(SafetyCertificateOutlined),
    permission: 'privacy.manage',
    inMenu: true,
    menuGroup: 'Staff and system',
    breadcrumb: ['Staff and system', 'Privacy requests'],
    component: () =>
      lazyPage(() =>
        import('../pages/privacy/privacy-page').then((m) => ({
          default: m.PrivacyPage,
        }))
      ),
  },
  {
    key: 'audit',
    path: '/audit',
    title: 'Activity log',
    icon: createElement(AuditOutlined),
    permission: 'audit.read',
    inMenu: true,
    menuGroup: 'Staff and system',
    breadcrumb: ['Staff and system', 'Activity log'],
    component: () =>
      lazyPage(() =>
        import('../pages/audit/audit-page').then((m) => ({
          default: m.AuditPage,
        }))
      ),
  },
  {
    key: 'notification-recovery',
    path: '/operations/jobs',
    title: 'Task recovery',
    icon: createElement(ReloadOutlined),
    permission: 'operations.jobs.read',
    inMenu: true,
    menuGroup: 'Staff and system',
    breadcrumb: ['Staff and system', 'Task recovery'],
    component: () =>
      lazyPage(() =>
        import('../pages/operations/jobs/notification-jobs-page').then((m) => ({
          default: m.NotificationJobsPage,
        }))
      ),
  },
]

export const templateRoutes: TemplateRoute[] = [
  ...commerceRoutes,
  {
    key: 'exception-404',
    path: '*',
    title: '404',
    icon: createElement(ExclamationCircleOutlined),
    permission: 'catalog.read',
    inMenu: false,
    breadcrumb: ['异常页', '404'],
    component: () =>
      lazyPage(() =>
        import('../pages/not-found-page').then((m) => ({
          default: m.NotFoundPage,
        }))
      ),
  },
]
