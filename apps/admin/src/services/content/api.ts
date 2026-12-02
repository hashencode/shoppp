import type {
  ContentArticle,
  ContentArticleWriteRequest,
  ContentPage,
  ContentPageWriteRequest,
  ContentTransitionRequest,
  StorefrontResourceReference,
} from '@shoppp/contracts'

import { apiClient } from '../../infrastructure/http/api-client'

export type ContentInclusion = {
  candidate: boolean
  candidateStale: boolean
  live: boolean
  liveStale: boolean
}
export type ContentPageRecord = ContentPage & { inclusion: ContentInclusion; route: string }
export type ContentArticleRecord = ContentArticle & { inclusion: ContentInclusion; route: string }
export type ContentKind = 'page' | 'article'

export const contentRefreshChannel = (kind: ContentKind) => ({
  channelName: `content-${kind}`,
  eventType: 'content-updated',
})

export type ContentMediaAsset = {
  alt: string
  height: number
  id: string
  productName: string
  src: string
  width: number
}

export type ContentMediaSource = 'content' | 'identity' | 'collection'

export async function fetchContentMedia(
  query = '',
  source: ContentMediaSource = 'content',
  page = 1,
  selected?: string,
  pageSize = 100
): Promise<ContentMediaAsset[]> {
  const paths: Record<ContentMediaSource, string> = {
    content: '/admin/content/media',
    identity: '/admin/settings/store-identity/media',
    collection: '/admin/catalog/collections/media',
  }
  const response = await apiClient.get<{ data: ContentMediaAsset[] }>(paths[source], {
    params: { page, pageSize, query: query || undefined, selected },
  })
  return response.data.data
}

type LinkDestination = StorefrontResourceReference & { name: string; path: string }

export const fetchContentLinkTargets = async (
  source: 'policy' | 'content',
  input: {
    kind: StorefrontResourceReference['kind']
    page: number
    pageSize: number
    query: string
    selected?: string
  }
) => {
  const response = await apiClient.get<{
    data: LinkDestination[]
    selectedResource?: LinkDestination | null
    page: number
    pageSize: number
    total: number
  }>(source === 'policy' ? '/admin/settings/policies/resources' : '/admin/content/resources', {
    params: { ...input, query: input.query || undefined },
  })
  return response.data
}

const base = (kind: ContentKind) => `/admin/content/${kind === 'page' ? 'pages' : 'articles'}`

export async function fetchContentList(
  kind: ContentKind,
  params: {
    page?: number
    pageSize?: number
    query?: string
    status?: 'draft' | 'published' | 'archived'
  }
) {
  const response = await apiClient.get<{
    data: Array<ContentPageRecord | ContentArticleRecord>
    meta: { total: number }
  }>(base(kind), { params })
  return { data: response.data.data, total: response.data.meta.total }
}

export async function fetchContentRecord(kind: 'page', id: string): Promise<ContentPageRecord>
export async function fetchContentRecord(kind: 'article', id: string): Promise<ContentArticleRecord>
export async function fetchContentRecord(kind: ContentKind, id: string) {
  const response = await apiClient.get<{ data: ContentPageRecord | ContentArticleRecord }>(
    `${base(kind)}/${encodeURIComponent(id)}`
  )
  return response.data.data
}

export async function createContentRecord(
  kind: 'page',
  input: ContentPageWriteRequest,
  idempotencyKey: string
): Promise<ContentPageRecord>
export async function createContentRecord(
  kind: 'article',
  input: ContentArticleWriteRequest,
  idempotencyKey: string
): Promise<ContentArticleRecord>
export async function createContentRecord(
  kind: ContentKind,
  input: ContentPageWriteRequest | ContentArticleWriteRequest,
  idempotencyKey: string
) {
  const response = await apiClient.post<{ data: ContentPageRecord | ContentArticleRecord }>(
    base(kind),
    input,
    { headers: { 'Idempotency-Key': idempotencyKey } }
  )
  return response.data.data
}

export async function updateContentRecord(
  kind: 'page',
  id: string,
  input: ContentPageWriteRequest,
  idempotencyKey: string
): Promise<ContentPageRecord>
export async function updateContentRecord(
  kind: 'article',
  id: string,
  input: ContentArticleWriteRequest,
  idempotencyKey: string
): Promise<ContentArticleRecord>
export async function updateContentRecord(
  kind: ContentKind,
  id: string,
  input: ContentPageWriteRequest | ContentArticleWriteRequest,
  idempotencyKey: string
) {
  const response = await apiClient.put<{ data: ContentPageRecord | ContentArticleRecord }>(
    `${base(kind)}/${encodeURIComponent(id)}`,
    input,
    { headers: { 'Idempotency-Key': idempotencyKey } }
  )
  return response.data.data
}

export async function transitionContentRecord(
  kind: ContentKind,
  id: string,
  action: 'archive' | 'publish',
  input: ContentTransitionRequest,
  idempotencyKey: string
) {
  const response = await apiClient.post<{ data: ContentPageRecord | ContentArticleRecord }>(
    `${base(kind)}/${encodeURIComponent(id)}/${action}`,
    input,
    { headers: { 'Idempotency-Key': idempotencyKey } }
  )
  return response.data.data
}
