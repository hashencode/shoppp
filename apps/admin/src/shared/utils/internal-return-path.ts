import { stripAppBasePath } from './app-base'

export const resolveInternalReturnPath = (
  value: string | null | undefined,
  appBasePath?: string
): string => {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return '/'
  }

  try {
    const origin = typeof window === 'undefined' ? 'http://localhost' : window.location.origin
    const parsed = new URL(value, origin)
    if (parsed.origin !== origin || !parsed.pathname.startsWith('/')) {
      return '/'
    }

    return stripAppBasePath(`${parsed.pathname}${parsed.search}${parsed.hash}`, appBasePath)
  } catch {
    return '/'
  }
}
