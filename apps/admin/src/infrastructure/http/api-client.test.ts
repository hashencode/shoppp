import { describe, expect, it } from '@rstest/core'
import {
  AxiosError,
  AxiosHeaders,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios'
import {
  apiClient,
  EXPORT_REQUEST_TIMEOUT_MS,
  normalizeApiError,
  resolveApiBaseUrl,
  UPLOAD_REQUEST_TIMEOUT_MS,
} from './api-client'

describe('request timeout policy', () => {
  it('uses 30 seconds for regular requests and no timeout for exports', () => {
    expect(apiClient.defaults.timeout).toBe(30_000)
    expect(EXPORT_REQUEST_TIMEOUT_MS).toBe(0)
    expect(UPLOAD_REQUEST_TIMEOUT_MS).toBe(0)
  })

  it('uses no timeout for FormData uploads without changing regular requests', async () => {
    const createAdapter = () => async (config: InternalAxiosRequestConfig) => ({
      data: null,
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    const formData = new FormData()
    formData.append('file', new File(['content'], 'example.txt'))

    const uploadResponse = await apiClient.request({
      url: '/upload',
      method: 'POST',
      data: formData,
      adapter: createAdapter(),
    })
    const regularResponse = await apiClient.request({
      url: '/save',
      method: 'POST',
      data: { name: 'example' },
      adapter: createAdapter(),
    })

    expect(uploadResponse.config.timeout).toBe(0)
    expect(regularResponse.config.timeout).toBe(30_000)
  })
})

type ErrorBody = {
  message?: unknown
  errorCode?: unknown
  details?: unknown
  error?: { code?: unknown; details?: unknown; message?: unknown }
}

const createAxiosError = ({
  message = 'request failed',
  code,
  status,
  data,
}: {
  message?: string
  code?: string
  status?: number
  data?: ErrorBody
}) => {
  const config = {
    url: '/api/mock',
    headers: new AxiosHeaders(),
  } as InternalAxiosRequestConfig
  const response =
    status === undefined
      ? undefined
      : ({
          status,
          statusText: String(status),
          headers: {},
          config,
          data: data ?? {},
        } as AxiosResponse<ErrorBody>)

  return new AxiosError<ErrorBody>(message, code, config, undefined, response)
}

describe('normalizeApiError', () => {
  it('should preserve reachable theme errors and details through the interceptor and repeated normalization', async () => {
    const original = createAxiosError({
      status: 409,
      data: {
        error: {
          code: 'storefront_experience_validation_stale',
          message: 'Private server prose',
          details: { expectedVersion: 2 },
        },
      },
    })
    let caught: unknown
    try {
      await apiClient.get('/admin/storefront-experiences/drafts/id', {
        adapter: async () => {
          throw original
        },
      })
    } catch (error) {
      caught = error
    }
    expect(caught).toMatchObject({
      code: 'storefront_experience_validation_stale',
      status: 409,
      details: { expectedVersion: 2 },
      cause: original,
    })
    expect(normalizeApiError(caught)).toBe(caught)
  })

  it('should keep timeout, 404 and server priorities above nested theme codes and reject callback-only codes', () => {
    for (const [status, code, expected] of [
      [409, undefined, 'storefront_experience_draft_conflict'],
      [404, undefined, 'RESOURCE_NOT_FOUND'],
      [503, undefined, 'QUERY_SERVER_ERROR'],
      [503, 'ECONNABORTED', 'QUERY_TIMEOUT'],
    ] as const) {
      const normalized = normalizeApiError(
        createAxiosError({
          status,
          code,
          data: {
            error: {
              code: 'storefront_experience_draft_conflict',
              message: 'Raw conflict',
              details: { version: 4 },
            },
          },
        })
      )
      expect(normalized).toMatchObject({ code: expected, status, details: { version: 4 } })
      expect(normalizeApiError(normalized)).toBe(normalized)
    }
    for (const code of ['unknown-theme-error', 'storefront_preview_build_result_conflict']) {
      const normalized = normalizeApiError(
        createAxiosError({ status: 409, data: { error: { code, message: 'Unsafe server text' } } })
      )
      expect(normalized.code).toBe('UNKNOWN_ERROR')
      expect(normalized.status).toBe(409)
    }
  })
  it('maps axios timeout to QUERY_TIMEOUT with status', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        code: 'ECONNABORTED',
        status: 504,
        data: { message: '请求超时' },
      })
    )

    expect(normalized.code).toBe('QUERY_TIMEOUT')
    expect(normalized.status).toBe(504)
    expect(normalized.message).toBe('请求超时')
  })

  it('maps 404 response to RESOURCE_NOT_FOUND', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        status: 404,
        data: { message: '记录不存在', errorCode: 'ROUTE_PARAM_INVALID' },
      })
    )

    expect(normalized.code).toBe('RESOURCE_NOT_FOUND')
    expect(normalized.status).toBe(404)
    expect(normalized.message).toBe('记录不存在')
  })

  it('maps 5xx response to QUERY_SERVER_ERROR', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        status: 500,
        data: { message: '服务异常' },
      })
    )

    expect(normalized.code).toBe('QUERY_SERVER_ERROR')
    expect(normalized.status).toBe(500)
    expect(normalized.message).toBe('服务异常')
  })

  it('uses business errorCode for non-404/5xx responses', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        status: 400,
        data: {
          message: '参数非法',
          errorCode: 'ROUTE_PARAM_INVALID',
        },
      })
    )

    expect(normalized.code).toBe('ROUTE_PARAM_INVALID')
    expect(normalized.status).toBe(400)
    expect(normalized.message).toBe('参数非法')
  })

  it('preserves shared administrator authentication error codes', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        status: 403,
        data: {
          message: 'Protected administrator reset denied',
          errorCode: 'protected_admin_password_reset_denied',
        },
      })
    )

    expect(normalized.code).toBe('protected_admin_password_reset_denied')
    expect(normalized.status).toBe(403)
  })

  it('reads a nested error envelope and preserves details and the transport cause', () => {
    const original = createAxiosError({
      status: 400,
      data: {
        error: {
          code: 'ROUTE_PARAM_MISSING_ID',
          message: '缺少记录 ID',
          details: { field: 'id' },
        },
      },
    })
    const normalized = normalizeApiError(original)

    expect(normalized.code).toBe('ROUTE_PARAM_MISSING_ID')
    expect(normalized.message).toBe('缺少记录 ID')
    expect(normalized.details).toEqual({ field: 'id' })
    expect(normalized.status).toBe(400)
    expect(normalized.cause).toBe(original)
  })

  it('rejects unknown response codes instead of leaking them into ApiError', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        status: 400,
        data: { message: '未知业务错误', errorCode: 'NOT_IN_TEMPLATE_CONTRACT' },
      })
    )

    expect(normalized.code).toBe('UNKNOWN_ERROR')
    expect(normalized.message).toBe('未知业务错误')
  })

  it('falls through an unknown flat code to a known nested code', () => {
    const normalized = normalizeApiError(
      createAxiosError({
        status: 400,
        data: {
          errorCode: 'NOT_IN_TEMPLATE_CONTRACT',
          error: { code: 'ROUTE_PARAM_INVALID', message: '嵌套错误' },
        },
      })
    )

    expect(normalized.code).toBe('ROUTE_PARAM_INVALID')
    expect(normalized.message).toBe('嵌套错误')
  })

  it('returns an already normalized ApiError unchanged', () => {
    const original = Object.assign(new Error('记录不存在'), {
      code: 'RESOURCE_NOT_FOUND' as const,
      status: 404,
    })

    expect(normalizeApiError(original)).toBe(original)
  })

  it('falls back to UNKNOWN_ERROR for non-axios errors', () => {
    const normalized = normalizeApiError(new Error('unexpected'))

    expect(normalized.code).toBe('UNKNOWN_ERROR')
    expect(normalized.status).toBeUndefined()
    expect(normalized.message).toBe('请求失败，请稍后重试。')
    expect(normalized.cause).toBeInstanceOf(Error)
  })
})

describe('resolveApiBaseUrl', () => {
  it('should use configured api base when provided', () => {
    expect(resolveApiBaseUrl('https://api.example.com')).toBe('https://api.example.com')
  })

  it('should fallback to the environment-isolated same-origin API gateway', () => {
    expect(resolveApiBaseUrl(undefined)).toBe('/api')
  })
})

describe('normalization provenance', () => {
  it('preserves the same normalized object, details and transport cause', () => {
    for (const status of [400, 401, 404, 500]) {
      const original = createAxiosError({
        status,
        data: {
          error: {
            code: 'stale_user_version',
            message: 'Conflict',
            details: { version: 4 },
          },
        },
      })
      const normalized = normalizeApiError(original)
      expect(normalized.cause).toBe(original)
      expect(normalized.details).toEqual({ version: 4 })
      expect(normalizeApiError(normalized)).toBe(normalized)
      expect(normalizeApiError(normalized).message).toBe('Conflict')
    }
  })

  it('keeps 401 authentication errors in the request owner', async () => {
    const original = createAxiosError({
      status: 401,
      data: {
        error: {
          code: 'admin_login_required',
          message: 'Administrator login is required.',
        },
      },
    })
    await expect(
      apiClient.get('/session', {
        adapter: async () => {
          throw original
        },
      })
    ).rejects.toMatchObject({ code: 'admin_login_required', status: 401, cause: original })
  })
})
