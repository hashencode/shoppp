// Shoppp: Use the admin locale, feedback context and the caller’s title for the PDF frame.
import React from 'react'
import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, rstest } from '@rstest/core'
import { App } from 'antd'
import { FilePreview } from './file-preview'

void React

const originalFetch = globalThis.fetch
const originalCreateObjectURL = window.URL.createObjectURL
const originalRevokeObjectURL = window.URL.revokeObjectURL

rstest.mock('./file-preview-pdf-content', () => {
  throw new Error('pdf module failed')
})

afterEach(() => {
  globalThis.fetch = originalFetch
  window.URL.createObjectURL = originalCreateObjectURL
  window.URL.revokeObjectURL = originalRevokeObjectURL
  Object.defineProperty(navigator, 'pdfViewerEnabled', {
    configurable: true,
    value: undefined,
  })
})

describe('FilePreview PDF module loading failure', () => {
  it('falls back to the native PDF viewer when the PDF.js module cannot load', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    globalThis.fetch = (async () =>
      ({
        ok: true,
        blob: async () => new Blob(['pdf'], { type: 'application/pdf' }),
      }) as Response) as typeof fetch
    window.URL.createObjectURL = () => 'blob:pdf-module-load-error'
    window.URL.revokeObjectURL = () => undefined
    render(<FilePreview title="PDF 预览" source="/course.pdf" fileName="course.pdf" />, {
      wrapper: App,
    })

    fireEvent.click(screen.getByRole('button', { name: '预览' }))

    expect((await screen.findByTitle('PDF 预览')).getAttribute('src')).toBe(
      'blob:pdf-module-load-error#toolbar=0&navpanes=0'
    )
    expect(screen.getByRole('button', { name: /下载文件/ })).toBeTruthy()
  })
})
