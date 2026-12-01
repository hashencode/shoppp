import { expect, it } from '@rstest/core'
import type { PublishedProductRevisionContent } from '../../services/catalog/api'
import { contentFromValues, revisionValues } from './published-revision-values'

it('keeps swatches, unrelated option groups and immutable media references on a staged option rename', () => {
  const content: PublishedProductRevisionContent = {
    name: 'Coat',
    description: 'Woven',
    seoTitle: 'Coat',
    seoDescription: 'Woven coat',
    media: [{ id: 'photo', r2Key: 'catalog/coat.jpg', altText: 'Coat', width: 100, height: 100 }],
    optionDefinitions: [
      { name: 'color', presentation: 'color', values: [{ label: 'Brown', swatch: '#885533' }] },
      { name: 'Size', presentation: 'text', values: [{ label: 'M' }] },
    ],
    variantOptions: [
      { id: 'variant', title: 'Original title', optionValues: { color: 'Brown', Size: 'M' } },
    ],
    presentation: {
      detailMediaId: 'photo',
      colorMediaIds: { Brown: ['photo'] },
      specifications: [],
    },
  }
  const values = revisionValues(content, 'coat')
  expect(contentFromValues(values, content)).toEqual(content)
  const changed = contentFromValues(
    {
      ...values,
      variants: [{ ...values.variants[0]!, optionValues: { color: 'Chestnut', Size: 'M' } }],
    },
    content
  )
  expect(changed.optionDefinitions).toEqual([
    { name: 'color', presentation: 'color', values: [{ label: 'Chestnut', swatch: '#885533' }] },
    content.optionDefinitions![1],
  ])
  expect(changed.variantOptions?.[0]).toEqual({
    id: 'variant',
    title: 'Chestnut / M',
    optionValues: { color: 'Chestnut', Size: 'M' },
  })
  expect(changed.media).toEqual(content.media)
  expect(changed.presentation).toEqual({
    ...content.presentation,
    colorMediaIds: { Chestnut: ['photo'] },
  })
})
