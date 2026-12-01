// Shoppp: Check the configured business permissions against grants from the current session.
import { useMemo } from 'react'
import { hasPermission, type PermissionKey } from '../../../infrastructure/auth/permissions'
import {
  getFormModeViewModel,
  parseFormModeParams,
  type ParsedFormMode,
} from '../../../routes/form-route-contract'
import type { FormPermissionContract } from '../contracts/page-permission-contract'
import type { Role } from '../../types/roles'

type UseFormModeAccessOptions = {
  searchParams: URLSearchParams
  role: Role
  permissions: FormPermissionContract
  /** Shoppp: permissions granted by the server session; the role alone grants nothing. */
  grantedPermissions?: readonly PermissionKey[]
}

type FormModeAccessResult = {
  parsedMode: ParsedFormMode
  modeView: ReturnType<typeof getFormModeViewModel> | null
  isReadonly: boolean
  permissionDenied: boolean
}

export const useFormModeAccess = ({
  searchParams,
  role,
  permissions,
  grantedPermissions,
}: UseFormModeAccessOptions): FormModeAccessResult => {
  const parsedMode = useMemo(() => parseFormModeParams(searchParams), [searchParams])
  const modeView = useMemo(
    () => (parsedMode.ok ? getFormModeViewModel(parsedMode.mode) : null),
    [parsedMode]
  )

  const permissionDenied = useMemo(() => {
    if (!parsedMode.ok) {
      return false
    }

    const requiredPermission = parsedMode.mode === 'readonly' ? permissions.read : permissions.write
    return !hasPermission(role, requiredPermission, grantedPermissions)
  }, [grantedPermissions, parsedMode, permissions, role])

  return {
    parsedMode,
    modeView,
    isReadonly: !modeView?.canEdit,
    permissionDenied,
  }
}
