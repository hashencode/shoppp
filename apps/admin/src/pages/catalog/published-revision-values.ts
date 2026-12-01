import type {
  ProductDetail,
  PublishedProductRevisionContent as Content,
  PublishedProductRevisionState,
} from '../../services/catalog/api'

export function revisionContent(
  detail: ProductDetail,
  state: PublishedProductRevisionState,
  editing: boolean
): Content {
  const definitions = JSON.parse(
    detail.product.option_definitions_json
  ) as Content['optionDefinitions']
  return {
    name: detail.product.name,
    description: detail.product.description,
    seoTitle: detail.product.seo_title,
    seoDescription: detail.product.seo_description,
    media: detail.media.map(({ alt_text: altText, height, id, r2_key: r2Key, width }) => ({
      altText,
      height,
      id,
      r2Key,
      width,
    })),
    ...(definitions?.length
      ? {
          optionDefinitions: definitions,
          variantOptions: detail.variants.map((item) => ({
            id: item.id,
            title: item.title,
            optionValues: JSON.parse(item.option_values_json) as Record<string, string>,
          })),
        }
      : {}),
    presentation: detail.product.presentation_json
      ? JSON.parse(detail.product.presentation_json)
      : null,
    ...state.published?.content,
    ...(editing && state.draft?.content),
  }
}

export function revisionValues(content: Content, slug: string) {
  return {
    name: content.name,
    slug,
    description: content.description,
    seoTitle: content.seoTitle,
    seoDescription: content.seoDescription,
    brand: content.presentation?.brand ?? '',
    eyebrow: content.presentation?.detail?.eyebrow ?? '',
    heading: content.presentation?.detail?.heading ?? '',
    body: content.presentation?.detail?.body ?? '',
    bullets: content.presentation?.detail?.bullets.join('\n') ?? '',
    specifications: content.presentation?.specifications ?? [],
    unverified: content.presentation?.purchaseStatus === 'unverified',
    media: content.media,
    variants: content.variantOptions ?? [],
  }
}
export type RevisionValues = ReturnType<typeof revisionValues>

export function contentFromValues(values: RevisionValues, baseline: Content): Content {
  const presentation = baseline.presentation
  const bullets = values.bullets
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
  const detail =
    values.eyebrow || values.heading || values.body || bullets.length || presentation?.detail
      ? {
          eyebrow: values.eyebrow.trim() || undefined,
          heading: values.heading.trim() || undefined,
          body: values.body.trim() || undefined,
          bullets,
        }
      : undefined
  const ids = new Set(values.media.map((item) => item.id))
  const mediaGroups = presentation?.colorMediaIds
  const previousVariants = new Map(baseline.variantOptions?.map((item) => [item.id, item]))
  const galleries = new Map<string, Set<string>>()
  if (mediaGroups) {
    // A renamed or split color keeps its original gallery. Merged colors share their images.
    for (const [oldColor, originalIds] of Object.entries(mediaGroups)) {
      const colors = previousVariants.size
        ? values.variants
            .filter((item) => previousVariants.get(item.id)?.optionValues.color === oldColor)
            .map((item) => item.optionValues.color)
            .filter((color): color is string => Boolean(color))
        : [oldColor]
      const kept = originalIds.filter((id) => ids.has(id))
      if (!kept.length) continue
      for (const color of new Set(colors)) {
        const gallery = galleries.get(color) ?? new Set<string>()
        for (const id of kept) gallery.add(id)
        galleries.set(color, gallery)
      }
    }
  }
  const variants = values.variants.map((item) => {
    const previous = previousVariants.get(item.id)
    return previous &&
      Object.entries(item.optionValues).some(([key, label]) => previous.optionValues[key] !== label)
      ? { ...item, title: Object.values(item.optionValues).join(' / ') }
      : item
  })
  const definitions = baseline.optionDefinitions?.map((definition) => {
    if (
      !variants.some(
        (item) =>
          previousVariants.get(item.id)?.optionValues[definition.name] !==
          item.optionValues[definition.name]
      )
    )
      return definition
    const labels = [
      ...new Set(
        variants
          .map((item) => item.optionValues[definition.name])
          .filter((label): label is string => Boolean(label))
      ),
    ]
    const choices = labels.map((label) => {
      const existing = definition.values.find((choice) => choice.label === label)
      if (existing) return existing
      const variant = variants.find((item) => item.optionValues[definition.name] === label)
      const previous = (variant && previousVariants.get(variant.id))?.optionValues[definition.name]
      const swatch = definition.values.find((choice) => choice.label === previous)?.swatch
      return swatch ? { label, swatch } : { label }
    })
    return { ...definition, values: choices }
  })
  return {
    ...baseline,
    name: values.name,
    description: values.description,
    seoTitle: values.seoTitle,
    seoDescription: values.seoDescription,
    media: values.media,
    ...(definitions ? { optionDefinitions: definitions, variantOptions: variants } : {}),
    presentation:
      presentation ||
      values.brand.trim() ||
      detail ||
      values.unverified ||
      values.specifications.length
        ? {
            ...presentation,
            brand: values.brand.trim() || undefined,
            detail,
            specifications: values.specifications,
            purchaseStatus: values.unverified ? 'unverified' : undefined,
            detailMediaId:
              presentation?.detailMediaId && ids.has(presentation.detailMediaId)
                ? presentation.detailMediaId
                : undefined,
            ...(mediaGroups
              ? {
                  colorMediaIds: Object.fromEntries(
                    [...galleries].map(([color, gallery]) => [color, [...gallery]])
                  ),
                }
              : {}),
          }
        : null,
  }
}
