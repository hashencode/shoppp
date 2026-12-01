// Shoppp: Check the configured business permissions against grants from the current session.
import { renderHook } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import type { FormPermissionContract } from '../contracts/page-permission-contract'
import { useFormModeAccess } from './use-form-mode-access'

const formPermissions: FormPermissionContract = {
  read: 'catalog.read',
  write: 'catalog.write',
}

describe('useFormModeAccess', () => {
  it('should use the configured read permission in readonly mode', () => {
    const { result } = renderHook(() =>
      useFormModeAccess({
        searchParams: new URLSearchParams('mode=readonly&id=1'),
        role: 'test_operator',
        grantedPermissions: ['catalog.read', 'content.write'],
        permissions: {
          ...formPermissions,
          read: 'catalog.write',
        },
      })
    )

    expect(result.current.permissionDenied).toBe(true)
  })

  it('should use the configured write permission in add mode', () => {
    const { result } = renderHook(() =>
      useFormModeAccess({
        searchParams: new URLSearchParams('mode=add'),
        role: 'test_operator',
        grantedPermissions: ['catalog.read', 'content.write'],
        permissions: {
          read: 'catalog.read',
          write: 'content.write',
        },
      })
    )

    expect(result.current.permissionDenied).toBe(false)
  })

  it('should deny add mode when the configured write permission is missing', () => {
    const { result } = renderHook(() =>
      useFormModeAccess({
        searchParams: new URLSearchParams('mode=add'),
        role: 'test_operator',
        grantedPermissions: ['catalog.read', 'content.write'],
        permissions: formPermissions,
      })
    )

    expect(result.current.permissionDenied).toBe(true)
  })
})
