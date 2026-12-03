import type { PageTemplate } from '@shoppp/contracts'
import type { useI18n } from '../../../shared/contexts/i18n-context'

export const editorPageLabels: Record<PageTemplate['pageType'], string> = {
  home: 'Home',
  collection: 'Collection',
  product: 'Product',
  content: 'Content',
  cart: 'Cart',
  checkout: 'Checkout',
  order: 'Order',
  policy: 'Policy',
}
export const editorRegionLabels: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(editorPageLabels).map(([type, label]) => [`fashion-store.${type}`, label])
  ),
  'fashion-store.promotion-item': 'Promotion',
  'fashion-store.hero': 'Hero',
  'fashion-store.hero-slide': 'Hero slide',
  'fashion-store.services': 'Services',
  'fashion-store.service': 'Service',
  'fashion-store.categories': 'Categories',
  'fashion-store.category': 'Category',
  'fashion-store.products': 'Products',
  'fashion-store.promotion': 'Promotion',
  'fashion-store.collection-feature': 'Featured collection',
  'fashion-store.brand-strip': 'Brands',
  'fashion-store.brand': 'Brand',
  'fashion-store.marquee': 'Marquee',
  'fashion-store.marquee-item': 'Marquee item',
  'fashion-store.editorial': 'Editorial',
  'fashion-store.editorial-card': 'Editorial card',
  'fashion-store.product-merchandising': 'Product groups',
}
export const editorRegionName = (type: string) =>
  editorRegionLabels[type] ?? type.replace(/^(fashion-store|core)\./, '').replaceAll('-', ' ')

export function editorInstanceName(
  instance: PageTemplate['sections'][number] | PageTemplate['sections'][number]['blocks'][number]
) {
  if (instance.type === 'fashion-store.products') {
    const layout =
      instance.settings['product-layout'] ??
      (instance.id.includes('featured') ? 'featured-products' : 'best-sellers')
    return layout === 'featured-products' ? 'Featured products' : 'Best sellers'
  }
  return editorRegionName(instance.type)
}

export function editorSectionTitle(
  section: PageTemplate['sections'][number],
  t: ReturnType<typeof useI18n>['t']
) {
  return section.editorName ?? t(editorInstanceName(section))
}

export function editorBlockTitle(
  block: PageTemplate['sections'][number]['blocks'][number],
  index: number,
  t: ReturnType<typeof useI18n>['t']
) {
  if (block.editorName) return block.editorName
  const { settings } = block
  if (block.type === 'fashion-store.hero-slide') {
    const title = typeof settings.title === 'string' ? settings.title.trim() : ''
    return title || t('Slide {number}', { number: index + 1 })
  }
  return String(
    settings.title ||
      settings.name ||
      settings.message ||
      settings.label ||
      t(editorRegionName(block.type))
  )
}
