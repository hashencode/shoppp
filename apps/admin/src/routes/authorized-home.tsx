import React from 'react'
import { hasPermission } from '../infrastructure/auth/permissions'
import { useAuth } from '../infrastructure/auth/use-auth'
import { Navigate } from 'react-router-dom'

void React

export const AuthorizedHome = () => {
  const { role, permissions } = useAuth()
  return (
    <Navigate
      to={hasPermission(role, 'reporting.read', permissions) ? '/dashboard' : '/welcome'}
      replace
    />
  )
}
