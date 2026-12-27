// Shoppp reads the Worker error envelope and retains commerce and administrator error codes.
import axios, { AxiosError } from 'axios'
import { adminAuthErrorCodeSchema, type AdminAuthErrorCode } from '@shoppp/contracts'

const NO_REQUEST_TIMEOUT_MS = 0

export const EXPORT_REQUEST_TIMEOUT_MS = NO_REQUEST_TIMEOUT_MS
export const UPLOAD_REQUEST_TIMEOUT_MS = NO_REQUEST_TIMEOUT_MS

const LOCAL_API_ERROR_CODES = [
  // Terminal statuses from assertFashionStagingOperatorRunApprovable (approval request).
  'fashion_u8_operator_run_canceled',
  'fashion_u8_operator_run_consumed',
  'fashion_u8_operator_run_expired',
  'fashion_u8_operator_run_rejected',
  // Theme editor request errors from service.ts, build.ts and catalog-resources.ts.
  'catalog_release_unavailable',
  'catalog_release_invalid',
  'idempotency_in_progress',
  'idempotency_unavailable',
  'catalog_identity_logo_media_missing',
  'catalog_identity_favicon_media_missing',
  'catalog_identity_social_share_media_missing',
  'store_identity_conflict',
  'store_identity_asset_invalid',
  'store_identity_logo_in_use',
  'invalid_brand_image_size',
  'unsupported_brand_image',
  'brand_image_unreadable',
  'invalid_brand_image',
  'storefront_theme_version_invalid',
  'storefront_theme_package_invalid',
  'storefront_theme_incompatible',
  'storefront_theme_preset_invalid',
  'storefront_experience_draft_conflict',
  'storefront_experience_draft_busy',
  'storefront_editor_session_unavailable',
  'storefront_experience_successor_source_invalid',
  'storefront_experience_validation_stale',
  'storefront_experience_validation_invalid',
  'storefront_experience_snapshot_conflict',
  'storefront_experience_migration_unavailable',
  'storefront_experience_migration_target_invalid',
  'storefront_experience_migration_stale',
  'storefront_experience_migration_conflicts',
  'storefront_experience_migration_invalid',
  'storefront_experience_migration_conflict',
  'storefront_preview_build_input_invalid',
  'storefront_preview_build_allocation_conflict',
  'storefront_preview_artifact_unavailable',
  'storefront_preview_origin_invalid',
  'fashion_u8_operator_run_conflict',
  'fashion_u8_operator_catalog_release_mismatch',
  'fashion_u8_operator_approval_conflict',
  'inventory_adjustment_invalid',
  'inventory_adjustment_conflict',
  'stale_collection_version',
  'collection_conflict',
  'collection_has_backlinks',
  'collection_redirect_conflict',
  'collection_redirect_invalid',
  'collection_not_found',
  'collection_product_invalid',
  'collection_cover_asset_invalid',
  'collection_reason_required',
  'policy_conflict',
  'policy_slug_conflict',
  'policy_referenced',
  'content_conflict',
  'content_media_invalid',
  'content_referenced',
  'content_redirect_required',
  'content_route_conflict',
  'content_transition_invalid',
  'navigation_conflict',
  'navigation_referenced',
  'navigation_target_unpublished',
  'navigation_transition_invalid',
  'catalog_candidate_sources_locked',
  'active_invitation_conflict',
  'self_user_change_denied',
  'protected_admin_change_denied',
  'stale_invitation_version',
  'notification_not_replayable',
  'last_admin_change_denied',
  'invalid_audit_cursor',
  'review_already_moderated',
  'role_has_dependencies',
  'role_key_conflict',
  'self_role_edit_denied',
  'stale_role_version',
  'stale_user_version',
  'system_role_archive_denied',
  'QUERY_TIMEOUT',
  'QUERY_SERVER_ERROR',
  'RESOURCE_NOT_FOUND',
  'ROUTE_PARAM_INVALID',
  'ROUTE_PARAM_MISSING_ID',
  'UNKNOWN_ERROR',
] as const

type LocalApiErrorCode = (typeof LOCAL_API_ERROR_CODES)[number]
export type ApiErrorCode = AdminAuthErrorCode | LocalApiErrorCode

function isLocalApiErrorCode(value: unknown): value is LocalApiErrorCode {
  return typeof value === 'string' && LOCAL_API_ERROR_CODES.some((candidate) => candidate === value)
}

function parseApiErrorCode(value: unknown): ApiErrorCode | undefined {
  const authCode = adminAuthErrorCodeSchema.safeParse(value)
  if (authCode.success) return authCode.data
  if (isLocalApiErrorCode(value)) return value
  return undefined
}

export type ApiError = Error & {
  code: ApiErrorCode
  details?: unknown
  status?: number
  cause?: unknown
}

const isApiError = (error: unknown): error is ApiError =>
  error instanceof Error && !axios.isAxiosError(error) && parseApiErrorCode((error as Partial<ApiError>).code) !== undefined

const toApiError = ({
  message,
  code,
  status,
  details,
  cause,
}: {
  message: string
  code: ApiErrorCode
  status?: number
  details?: unknown
  cause?: unknown
}): ApiError => Object.assign(new Error(message), { code, status, details, cause })

export const resolveApiBaseUrl = (apiBase?: string): string => {
  return apiBase || '/api'
}

export const normalizeApiError = (error: unknown): ApiError => {
  if (isApiError(error)) return error

  if (axios.isAxiosError(error)) {
    const axiosError = error as AxiosError<{
      message?: unknown
      errorCode?: unknown
      details?: unknown
      error?: { code?: unknown; details?: unknown; message?: unknown }
    }>
    const status = axiosError.response?.status
    const responseData = axiosError.response?.data
    const nestedError = responseData?.error
    const message =
      (typeof nestedError?.message === 'string' && nestedError.message.trim()
        ? nestedError.message
        : undefined) ??
      (typeof responseData?.message === 'string' && responseData.message.trim()
        ? responseData.message
        : undefined) ??
      axiosError.message ??
      '请求失败，请稍后重试。'
    const details = nestedError?.details ?? responseData?.details

    if (axiosError.code === 'ECONNABORTED') {
      return toApiError({ message, code: 'QUERY_TIMEOUT', status, details, cause: error })
    }

    const errorCode =
      parseApiErrorCode(responseData?.errorCode) ?? parseApiErrorCode(nestedError?.code)

    if (status === 404) {
      const code =
        errorCode === 'collection_not_found' || errorCode === 'storefront_editor_session_unavailable'
          ? errorCode
          : 'RESOURCE_NOT_FOUND'
      return toApiError({ message, code, status, details, cause: error })
    }

    if (status && status >= 500) {
      const code = errorCode === 'admin_auth_not_configured' ? errorCode : 'QUERY_SERVER_ERROR'
      return toApiError({ message, code, status, details, cause: error })
    }

    if (errorCode) {
      return toApiError({ message, code: errorCode, status, details, cause: error })
    }

    return toApiError({ message, code: 'UNKNOWN_ERROR', status, details, cause: error })
  }

  if (error instanceof Error) {
    const candidate = error as Error & { status?: number; details?: unknown }
    return toApiError({
      message: '请求失败，请稍后重试。',
      code: 'UNKNOWN_ERROR',
      status: candidate.status,
      details: candidate.details,
      cause: error,
    })
  }

  return toApiError({ message: '请求失败，请稍后重试。', code: 'UNKNOWN_ERROR', cause: error })
}

export const apiClient = axios.create({
  // Production uses the environment-isolated same-origin Worker service binding.
  baseURL: resolveApiBaseUrl(import.meta.env.PUBLIC_API_BASE),
  timeout: 30_000,
})

apiClient.interceptors.request.use((config) => {
  if (
    (typeof FormData !== 'undefined' && config.data instanceof FormData) ||
    (typeof Blob !== 'undefined' && config.data instanceof Blob)
  ) {
    config.timeout = UPLOAD_REQUEST_TIMEOUT_MS
  }

  return config
})

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (axios.isCancel(error)) {
      return Promise.reject(error)
    }
    return Promise.reject(normalizeApiError(error))
  }
)
