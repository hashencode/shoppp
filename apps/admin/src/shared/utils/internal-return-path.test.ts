import { describe, expect, it } from '@rstest/core'
import { resolveInternalReturnPath } from './internal-return-path'

describe('resolveInternalReturnPath', () => {
  it('preserves an internal pathname, search, and hash', () => {
    expect(resolveInternalReturnPath('/template/list?page=2#results')).toBe(
      '/template/list?page=2#results'
    )
  })

  it('strips the configured app basename', () => {
    expect(resolveInternalReturnPath('/admin/template/list?page=2#results', '/admin')).toBe(
      '/template/list?page=2#results'
    )
  })

  it.each([
    ['protocol-relative URL', '//evil.example/path'],
    ['backslash URL', '/\\evil.example/path'],
    ['absolute URL', 'https://evil.example/path'],
    ['scheme URL', 'javascript:alert(1)'],
    ['missing URL', undefined],
  ])('falls back to root for %s', (_label, value) => {
    expect(resolveInternalReturnPath(value)).toBe('/')
  })
})
