import { parseFormModeParams, type FormMode } from '../../routes/form-route-contract'

export const collectionRefreshChannel = {
  channelName: 'catalog-collections',
  eventType: 'collection-saved',
}

export function productReturnPath(params: URLSearchParams) {
  const target = params.get('returnTo')
  if (!target?.startsWith('/catalog/products/form?')) return null
  const source = new URLSearchParams(target.slice('/catalog/products/form?'.length))
  const mode = parseFormModeParams(source)
  const sourceProduct = params.get('handoffProductId')
  if (!mode.ok || mode.mode === 'add' || (sourceProduct && mode.resourceKey !== sourceProduct))
    return null
  return target
}

export function collectionFormPath(mode: FormMode, source: URLSearchParams, id?: string) {
  const params = new URLSearchParams({ mode })
  if (id) params.set('id', id)
  const productId = source.get('handoffProductId')
  const returnTo = productReturnPath(source)
  if (productId) params.set('handoffProductId', productId)
  if (returnTo) params.set('returnTo', returnTo)
  if (source.get('from') === 'setup-guide') params.set('from', 'setup-guide')
  return `/catalog/collections/form?${params}`
}
