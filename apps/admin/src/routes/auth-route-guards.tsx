import React, { useEffect, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { Spin } from 'antd'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../infrastructure/auth/use-auth'
import { resolveInternalReturnPath } from '../shared/utils/internal-return-path'
void React

const AUTH_LOADING_INDICATOR_DELAY_MS = 3_000

const DelayedAuthSpinner = () => {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setVisible(true), AUTH_LOADING_INDICATOR_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [])

  if (!visible) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      data-testid="auth-loading-indicator"
    >
      <Spin size="large" />
    </div>
  )
}

export const RequireAuth = ({ children }: PropsWithChildren) => {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <DelayedAuthSpinner />
  }

  if (!isAuthenticated) {
    const from = resolveInternalReturnPath(`${location.pathname}${location.search}${location.hash}`)
    return <Navigate to="/login" replace state={{ from }} />
  }

  return children
}

export const RedirectIfAuthenticated = ({ children }: PropsWithChildren) => {
  const { isAuthenticated, isLoading } = useAuth()
  const location = useLocation()

  if (isLoading) {
    return <DelayedAuthSpinner />
  }

  if (isAuthenticated) {
    const requestedFrom = (location.state as { from?: unknown } | null)?.from
    const target =
      typeof requestedFrom === 'string' ? resolveInternalReturnPath(requestedFrom) : '/'
    return <Navigate to={target === '/login' ? '/' : target} replace />
  }

  return children
}
