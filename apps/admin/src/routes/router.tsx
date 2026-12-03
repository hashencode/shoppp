// The merchant console mounts authenticated commerce routes; template examples run separately.
import { Navigate, Outlet, createBrowserRouter, useLocation, useParams } from 'react-router-dom'
import { LoginPage } from '../pages/auth/login-page'
import { ForgotPasswordPage } from '../pages/auth/forgot-password-page'
import { ResetPasswordPage } from '../pages/auth/reset-password-page'
import { ActivateAccountPage } from '../pages/auth/activate-account-page'
import { PermissionGuard } from '../shared/components/permission-guard'
import { RouteErrorBoundary } from '../shared/components/route-error-boundary'
import { AppShell } from '../shared/layout/app-shell'
import { APP_BASE_PATH } from '../shared/utils/app-base'
import { RedirectIfAuthenticated, RequireAuth } from './auth-route-guards'
import { templateRoutes, type TemplateRoute } from './routes.config'

type RouteIssue = {
  code: 'ROUTE_DUPLICATE_KEY' | 'ROUTE_DUPLICATE_PATH' | 'ROUTE_INVALID'
  message: string
}

const validateTemplateRoutes = (routes: TemplateRoute[]): RouteIssue[] => {
  const issues: RouteIssue[] = []
  const keySet = new Set<string>()
  const pathSet = new Set<string>()

  for (const route of routes) {
    if (!route.key || !route.path || !route.title || route.permission === undefined) {
      issues.push({
        code: 'ROUTE_INVALID',
        message: `Route ${route.key || 'unknown'} has missing required fields`,
      })
      continue
    }

    if (keySet.has(route.key)) {
      issues.push({
        code: 'ROUTE_DUPLICATE_KEY',
        message: `Duplicate route key: ${route.key}`,
      })
    }

    if (pathSet.has(route.path)) {
      issues.push({
        code: 'ROUTE_DUPLICATE_PATH',
        message: `Duplicate route path: ${route.path}`,
      })
    }

    keySet.add(route.key)
    pathSet.add(route.path)
  }

  return issues
}

const toRootChildPath = (path: string) => {
  if (!path.startsWith('/')) {
    return path
  }

  return path.slice(1)
}

const routeIssues = validateTemplateRoutes(templateRoutes)
const routerOptions = APP_BASE_PATH ? { basename: APP_BASE_PATH } : undefined
const invalidRouter = createBrowserRouter(
  [
    {
      path: '*',
      element: (
        <RouteErrorBoundary
          errorCode={routeIssues[0]?.code ?? 'ROUTE_INVALID'}
          detail={routeIssues.map((issue) => issue.message).join('; ')}
        />
      ),
    },
  ],
  routerOptions
)

function LegacyThemeEditorRedirect() {
  const { draftId } = useParams()
  const { search, hash } = useLocation()
  return (
    <Navigate
      replace
      to={{ pathname: `/storefront/editor/${encodeURIComponent(draftId!)}`, search, hash }}
    />
  )
}

const merchantRoutes = templateRoutes.filter(
  ({ path }) => path !== '*' && !path.startsWith('/dev') && !path.startsWith('/template')
)
const guardedRoute = (route: TemplateRoute) => ({
  path: toRootChildPath(route.path),
  element:
    route.permission === null ? (
      route.component()
    ) : (
      <PermissionGuard permission={route.permission}>{route.component()}</PermissionGuard>
    ),
})

const validRouter = createBrowserRouter(
  [
    {
      path: '/login',
      element: (
        <RedirectIfAuthenticated>
          <LoginPage />
        </RedirectIfAuthenticated>
      ),
    },
    {
      path: '/forgot-password',
      element: (
        <RedirectIfAuthenticated>
          <ForgotPasswordPage />
        </RedirectIfAuthenticated>
      ),
    },
    {
      path: '/reset-password',
      element: (
        <RedirectIfAuthenticated>
          <ResetPasswordPage />
        </RedirectIfAuthenticated>
      ),
    },
    {
      path: '/activate',
      element: (
        <RedirectIfAuthenticated>
          <ActivateAccountPage />
        </RedirectIfAuthenticated>
      ),
    },
    {
      path: '/',
      element: (
        <RequireAuth>
          <Outlet />
        </RequireAuth>
      ),
      children: [
        { path: 'storefront/themes/:draftId', element: <LegacyThemeEditorRedirect /> },
        ...merchantRoutes.filter((route) => route.fullscreen).map(guardedRoute),
        {
          element: <AppShell routes={templateRoutes} />,
          children: [
            { index: true, element: <Navigate to="/dashboard" replace /> },
            ...merchantRoutes.filter((route) => !route.fullscreen).map(guardedRoute),
          ],
        },
      ],
    },
    {
      path: '*',
      element: <Navigate to="/" replace />,
    },
  ],
  routerOptions
)

export const router = routeIssues.length > 0 ? invalidRouter : validRouter
