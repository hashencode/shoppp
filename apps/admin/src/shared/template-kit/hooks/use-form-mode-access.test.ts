import { renderHook } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import type { FormPermissionContract } from '../contracts/page-permission-contract'
import { useFormModeAccess } from './use-form-mode-access'

const formPermissions: FormPermissionContract = {
  read: 'form.read',
  write: 'form.write',
}

describe('useFormModeAccess', () => {
  it('should use the configured read permission in readonly mode', () => {
    const { result } = renderHook(() =>
      useFormModeAccess({
        searchParams: new URLSearchParams('mode=readonly&id=1'),
        role: 'viewer',
        permissions: {
          ...formPermissions,
          read: 'form.write',
        },
      })
    )

    expect(result.current.permissionDenied).toBe(true)
  })

  it('should use the configured write permission in add mode', () => {
    const { result } = renderHook(() =>
      useFormModeAccess({
        searchParams: new URLSearchParams('mode=add'),
        role: 'viewer',
        permissions: {
          read: 'form.read',
          write: 'dashboard.read',
        },
      })
    )

    expect(result.current.permissionDenied).toBe(false)
  })

  it('should deny add mode when the configured write permission is missing', () => {
    const { result } = renderHook(() =>
      useFormModeAccess({
        searchParams: new URLSearchParams('mode=add'),
        role: 'viewer',
        permissions: formPermissions,
      })
    )

    expect(result.current.permissionDenied).toBe(true)
  })
})
