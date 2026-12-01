import { describe, expect, it } from '@rstest/core'
import {
  buildNativePdfUrl,
  createPdfPreviewFallbackState,
  reducePdfPreviewFallbackState,
} from './pdf-preview-fallback'

describe('pdf preview fallback', () => {
  it('starts with the PDF.js renderer', () => {
    const initialState = createPdfPreviewFallbackState('/course.pdf', 2)

    expect(initialState).toEqual({ source: '/course.pdf', session: 2, renderer: 'pdfjs' })
  })

  it('routes PDF.js failures through native support', () => {
    const state = createPdfPreviewFallbackState('/course.pdf', 1)

    expect(
      reducePdfPreviewFallbackState(state, {
        type: 'pdfjs-error',
        source: '/course.pdf',
        session: 1,
        nativeSupported: true,
      }).renderer
    ).toBe('native')
    expect(
      reducePdfPreviewFallbackState(state, {
        type: 'pdfjs-error',
        source: '/course.pdf',
        session: 1,
        nativeSupported: false,
      }).renderer
    ).toBe('download')
  })

  it('routes an observable native iframe failure to download', () => {
    expect(
      reducePdfPreviewFallbackState(
        { source: '/course.pdf', session: 1, renderer: 'native' },
        { type: 'native-error', source: '/course.pdf', session: 1 }
      ).renderer
    ).toBe('download')
  })

  it('ignores duplicate failures after the renderer has advanced', () => {
    const nativeState = { source: '/course.pdf', session: 1, renderer: 'native' } as const
    const downloadState = { source: '/course.pdf', session: 1, renderer: 'download' } as const

    expect(
      reducePdfPreviewFallbackState(nativeState, {
        type: 'pdfjs-error',
        source: '/course.pdf',
        session: 1,
        nativeSupported: true,
      })
    ).toBe(nativeState)
    expect(
      reducePdfPreviewFallbackState(downloadState, {
        type: 'native-error',
        source: '/course.pdf',
        session: 1,
      })
    ).toBe(downloadState)
  })

  it('ignores delayed errors for an inactive source or session', () => {
    const state = createPdfPreviewFallbackState('/updated.pdf', 2)

    expect(
      reducePdfPreviewFallbackState(state, {
        type: 'pdfjs-error',
        source: '/old.pdf',
        session: 2,
        nativeSupported: true,
      })
    ).toBe(state)
    expect(
      reducePdfPreviewFallbackState(state, {
        type: 'pdfjs-error',
        source: '/updated.pdf',
        session: 1,
        nativeSupported: true,
      })
    ).toBe(state)
  })

  it('adds native viewer options after an existing query or hash', () => {
    expect(buildNativePdfUrl('/course.pdf?token=1')).toBe(
      '/course.pdf?token=1#toolbar=0&navpanes=0'
    )
    expect(buildNativePdfUrl('/course.pdf#page=2')).toBe('/course.pdf#page=2&toolbar=0&navpanes=0')
  })
})
