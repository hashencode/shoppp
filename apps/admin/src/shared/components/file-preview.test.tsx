// Shoppp: Use the admin locale, feedback context and the caller’s title for the PDF frame.
import React from 'react'
import { render } from '../../test/render-with-app'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, rstest } from '@rstest/core'
import { Button } from 'antd'
import { FilePreview } from './file-preview'

void React

let throwPdfPageRender = false
let pdfPageErrorMode: 'load' | 'render' | null = null
const pdfDocumentLoadErrorCallbacks: Array<(error: Error) => void> = []

rstest.mock('react-pdf', () => ({
  pdfjs: {
    GlobalWorkerOptions: {},
  },
  Document: ({
    children,
    file,
    onLoadError,
    onLoadSuccess,
  }: {
    children?: React.ReactNode
    file?: string
    onLoadError?: (error: Error) => void
    onLoadSuccess?: (result: { numPages: number }) => void
  }) => {
    if (onLoadError && !pdfDocumentLoadErrorCallbacks.includes(onLoadError)) {
      pdfDocumentLoadErrorCallbacks.push(onLoadError)
    }

    return (
      <div data-testid="pdf-document">
        {file?.includes('broken') ? (
          <button type="button" onClick={() => onLoadError?.(new Error('load failed'))}>
            模拟 PDF 加载失败
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                throwPdfPageRender = file === '/render-error.pdf'
                pdfPageErrorMode = file?.includes('page-load-error')
                  ? 'load'
                  : file?.includes('page-render-error')
                    ? 'render'
                    : null
                onLoadSuccess?.({ numPages: 2 })
              }}
            >
              模拟 PDF 加载完成
            </button>
            {children}
          </>
        )}
      </div>
    )
  },
  Page: ({
    onLoadError,
    onRenderError,
    onRenderSuccess,
    pageNumber,
    width,
  }: {
    onLoadError?: (error: Error) => void
    onRenderError?: (error: Error) => void
    onRenderSuccess?: () => void
    pageNumber: number
    width: number
  }) => {
    if (throwPdfPageRender) {
      throw new Error('render failed')
    }

    return (
      <div data-testid={`pdf-page-${pageNumber}`} data-width={width}>
        <button type="button" onClick={() => onRenderSuccess?.()}>
          模拟第 {pageNumber} 页渲染完成
        </button>
        {pageNumber === 1 && pdfPageErrorMode === 'load' ? (
          <button type="button" onClick={() => onLoadError?.(new Error('page load failed'))}>
            模拟 PDF 页面加载失败
          </button>
        ) : null}
        {pageNumber === 1 && pdfPageErrorMode === 'render' ? (
          <button type="button" onClick={() => onRenderError?.(new Error('page render failed'))}>
            模拟 PDF 页面渲染失败
          </button>
        ) : null}
      </div>
    )
  },
}))

rstest.mock('./video-player', () => ({
  VideoPlayer: ({
    onError,
    source,
    sourceKind,
  }: {
    onError?: (message: string) => void
    source: string
    sourceKind: string
  }) => (
    <div data-testid="video-player" data-source={source} data-source-kind={sourceKind}>
      <button type="button" onClick={() => onError?.('视频预览加载失败')}>
        模拟视频错误
      </button>
    </div>
  ),
}))

class ResizeObserverMock {
  private readonly callback: ResizeObserverCallback

  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
  }

  observe(target: Element) {
    this.callback(
      [
        {
          target,
          contentRect: { width: 420 },
        } as ResizeObserverEntry,
      ],
      this as unknown as ResizeObserver
    )
  }

  unobserve() {}
  disconnect() {}
}

globalThis.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
  configurable: true,
  get: () => 420,
})

let fetchedUrl = ''
let fetchedCredentials: RequestCredentials | undefined
let anchorClickCalled = 0
let clickedDownload = ''
let windowOpenCalled = 0

const originalFetch = globalThis.fetch
const originalCreateObjectURL = window.URL.createObjectURL
const originalRevokeObjectURL = window.URL.revokeObjectURL
const originalAnchorClick = HTMLAnchorElement.prototype.click
const originalWindowOpen = window.open

beforeEach(() => {
  throwPdfPageRender = false
  pdfPageErrorMode = null
  pdfDocumentLoadErrorCallbacks.length = 0
  fetchedUrl = ''
  fetchedCredentials = undefined
  anchorClickCalled = 0
  clickedDownload = ''
  windowOpenCalled = 0

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    fetchedUrl = String(input)
    fetchedCredentials = init?.credentials

    return {
      ok: true,
      blob: async () => new Blob(['file'], { type: 'application/octet-stream' }),
      headers: new Headers({
        'content-disposition': "attachment; filename*=UTF-8''ticket.pdf",
      }),
    } as Response
  }) as typeof fetch

  window.URL.createObjectURL = () => 'blob:file-preview-test'
  window.URL.revokeObjectURL = () => undefined
  HTMLAnchorElement.prototype.click = function click() {
    anchorClickCalled += 1
    clickedDownload = this.download
  }
  window.open = (() => {
    windowOpenCalled += 1
    return null
  }) as typeof window.open
})

afterEach(() => {
  globalThis.fetch = originalFetch
  window.URL.createObjectURL = originalCreateObjectURL
  window.URL.revokeObjectURL = originalRevokeObjectURL
  HTMLAnchorElement.prototype.click = originalAnchorClick
  window.open = originalWindowOpen
  Object.defineProperty(navigator, 'pdfViewerEnabled', {
    configurable: true,
    value: undefined,
  })
})

describe('FilePreview', () => {
  it('keeps the same PDF loading indicator until the first page renders', async () => {
    const view = render(<FilePreview open title="课件预览" source="/courseware.pdf" />)

    const loading = screen.getByRole('status')
    const viewport = loading.parentElement as HTMLElement
    expect(viewport.style.backgroundColor).not.toBe('')
    expect(viewport.getAttribute('aria-busy')).toBe('true')

    await screen.findByRole('button', { name: '模拟 PDF 加载完成' })
    expect(screen.getAllByRole('status')).toEqual([loading])
    fireEvent.click(screen.getByRole('button', { name: '模拟 PDF 加载完成' }))
    expect(screen.getAllByRole('status')).toEqual([loading])

    fireEvent.click(screen.getByRole('button', { name: '模拟第 2 页渲染完成' }))
    expect(screen.getAllByRole('status')).toEqual([loading])
    fireEvent.click(screen.getByRole('button', { name: '模拟第 1 页渲染完成' }))
    expect(screen.queryByRole('status')).toBeNull()
    expect(viewport.getAttribute('aria-busy')).toBe('false')
    view.rerender(<FilePreview open title="课件预览" source="/updated.pdf" />)
    expect(screen.getByRole('status').parentElement?.getAttribute('aria-busy')).toBe('true')
  })

  it('classifies image from trusted MIME before the file name', async () => {
    render(
      <FilePreview
        title="图片预览"
        source="/uploads/file.bin?token=1"
        fileName="document.pdf"
        contentType="image/png"
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览' }))

    await waitFor(() => expect(document.querySelector('.ant-image-preview')).toBeTruthy())
    expect(screen.queryByRole('dialog', { name: '图片预览' })).toBeNull()
    expect(windowOpenCalled).toBe(0)
  })

  it('renders PDF pages responsively and falls back to native preview after a document failure', async () => {
    const view = render(
      <FilePreview title="课件预览" source="/courseware.pdf?token=1" fileName="课程讲义.PDF" />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载完成' }))
    expect((await screen.findByTestId('pdf-page-1')).getAttribute('data-width')).toBe('388')
    expect(screen.getByTestId('pdf-page-2')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /关.*闭/ }))
    view.rerender(
      <FilePreview
        title="课件预览"
        source="/broken.pdf"
        fileName="课程讲义"
        trigger={<Button>查看课件</Button>}
      />
    )
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    fireEvent.click(screen.getByRole('button', { name: '查看课件' }))

    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))
    const nativePreview = await screen.findByTitle('课件预览')
    expect(fetchedUrl).toBe('/broken.pdf')
    expect(fetchedCredentials).toBe('include')
    expect(nativePreview.getAttribute('src')).toBe('blob:file-preview-test#toolbar=0&navpanes=0')
    expect(screen.getByRole('button', { name: /下载文件/ })).toBeTruthy()

    fireEvent.error(nativePreview)
    await waitFor(() => expect(screen.queryByTitle('课件预览')).toBeNull())
    expect(screen.getByText('PDF 预览加载失败')).toBeTruthy()
  })

  it('falls back only once when PDF rendering throws', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    render(<FilePreview title="课件预览" source="/render-error.pdf" fileName="渲染异常.pdf" />)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载完成' }))

    expect(await screen.findByTitle('课件预览')).toBeTruthy()
    expect(screen.getAllByTitle('课件预览')).toHaveLength(1)
  })

  it('falls back after a PDF page fails to load following document success', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    render(
      <FilePreview title="课件预览" source="/page-load-error.pdf" fileName="页面加载异常.pdf" />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载完成' }))
    fireEvent.click(screen.getByRole('button', { name: '模拟 PDF 页面加载失败' }))

    expect(await screen.findByTitle('课件预览')).toBeTruthy()
  })

  it('falls back after a PDF page fails to render following document success', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    render(
      <FilePreview title="课件预览" source="/page-render-error.pdf" fileName="页面渲染异常.pdf" />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载完成' }))
    fireEvent.click(screen.getByRole('button', { name: '模拟 PDF 页面渲染失败' }))

    expect(await screen.findByTitle('课件预览')).toBeTruthy()
  })

  it('falls back when the native PDF fetch rejects', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    globalThis.fetch = (async () => {
      throw new Error('cors blocked')
    }) as typeof fetch
    render(<FilePreview title="课件预览" source="/broken.pdf" fileName="课程讲义.pdf" />)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))

    expect(await screen.findByText('PDF 预览加载失败')).toBeTruthy()
    expect(screen.queryByTitle('课件预览')).toBeNull()
  })

  it('does not treat a native iframe load event as proof that the PDF rendered', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    let resolveFetch: ((response: Response) => void) | undefined
    globalThis.fetch = (() =>
      new Promise<Response>((resolve) => {
        resolveFetch = resolve
      })) as typeof fetch
    render(<FilePreview title="课件预览" source="/broken.pdf" fileName="课程讲义.pdf" />)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    const loading = screen.getByRole('status')
    const viewport = loading.parentElement as HTMLElement
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))
    await waitFor(() => expect(resolveFetch).toBeDefined())
    expect(screen.getAllByRole('status')).toEqual([loading])
    expect(viewport.getAttribute('aria-busy')).toBe('true')

    await act(async () => {
      resolveFetch?.({
        ok: true,
        blob: async () => new Blob(['pdf'], { type: 'application/pdf' }),
      } as Response)
    })
    const nativePreview = await screen.findByTitle('课件预览')
    expect(nativePreview.parentElement).toBe(viewport)
    expect(screen.queryByRole('status')).toBeNull()
    expect(viewport.getAttribute('aria-busy')).toBe('false')
    fireEvent.load(nativePreview)

    expect(screen.getByTitle('课件预览')).toBe(nativePreview)
    expect(screen.queryByText('PDF 预览加载失败')).toBeNull()
  })

  it('listens before assigning the native iframe source and observes a synchronous error', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    const calls: string[] = []
    const originalFrameSource = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'src')
    const originalAddEventListener = HTMLIFrameElement.prototype.addEventListener
    const addEventListenerSpy = rstest
      .spyOn(HTMLIFrameElement.prototype, 'addEventListener')
      .mockImplementation(function addEventListener(
        this: HTMLIFrameElement,
        type: string,
        listener: EventListenerOrEventListenerObject,
        options?: boolean | AddEventListenerOptions
      ) {
        if (type === 'error') calls.push('listener')
        return originalAddEventListener.call(this, type, listener, options)
      })
    const frameSourceSpy = rstest
      .spyOn(HTMLIFrameElement.prototype, 'src', 'set')
      .mockImplementation(function setFrameSource(this: HTMLIFrameElement, value: string) {
        calls.push('src')
        originalFrameSource?.set?.call(this, value)
        this.dispatchEvent(new Event('error'))
      })

    try {
      render(<FilePreview title="课件预览" source="/broken.pdf" fileName="课程讲义.pdf" />)
      fireEvent.click(screen.getByRole('button', { name: '预览' }))
      fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))

      expect(await screen.findByText('PDF 预览加载失败')).toBeTruthy()
      expect(calls).toEqual(['listener', 'src'])
    } finally {
      addEventListenerSpy.mockRestore()
      frameSourceSpy.mockRestore()
    }
  })

  it('aborts a pending native fetch without reporting a preview failure', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    let rejectFetch: ((reason?: unknown) => void) | undefined
    let fetchSignal: AbortSignal | undefined
    globalThis.fetch = ((_: RequestInfo | URL, init?: RequestInit) => {
      fetchSignal = init?.signal ?? undefined
      return new Promise<Response>((_, reject) => {
        rejectFetch = reject
      })
    }) as typeof fetch
    const view = render(
      <FilePreview title="课件预览" source="/broken.pdf" fileName="课程讲义.pdf" />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))
    await waitFor(() => expect(fetchSignal).toBeDefined())
    view.unmount()

    expect(fetchSignal?.aborted).toBe(true)
    await act(async () => {
      rejectFetch?.(new DOMException('Aborted', 'AbortError'))
      await Promise.resolve()
    })
    expect(screen.queryByText('PDF 预览加载失败')).toBeNull()
  })

  it('aborts a pending native fetch and falls back after the bounded timeout', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    let fetchSignal: AbortSignal | undefined
    let fetchCredentials: RequestCredentials | undefined
    globalThis.fetch = ((_: RequestInfo | URL, init?: RequestInit) => {
      fetchSignal = init?.signal ?? undefined
      fetchCredentials = init?.credentials
      return new Promise<Response>((_, reject) => {
        fetchSignal?.addEventListener('abort', () => {
          reject(new DOMException('Aborted', 'AbortError'))
        })
      })
    }) as typeof fetch
    render(<FilePreview title="课件预览" source="/broken.pdf" fileName="课程讲义.pdf" />)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    const documentFailure = await screen.findByRole('button', { name: '模拟 PDF 加载失败' })
    rstest.useFakeTimers()
    try {
      fireEvent.click(documentFailure)
      expect(fetchSignal).toBeDefined()
      expect(fetchCredentials).toBe('include')

      await act(async () => {
        await rstest.advanceTimersByTimeAsync(15_000)
      })

      expect(fetchSignal?.aborted).toBe(true)
      expect(screen.getByText('PDF 预览加载失败')).toBeTruthy()
      expect(screen.queryByTitle('课件预览')).toBeNull()
    } finally {
      rstest.useRealTimers()
    }
  })

  it('starts from PDF.js after A to B to A and ignores the old PDF.js error', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    const view = render(
      <FilePreview title="课件预览" source="/broken-a.pdf" fileName="课程讲义.pdf" />
    )

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    await screen.findByRole('button', { name: '模拟 PDF 加载失败' })
    const delayedSourceAFailure = pdfDocumentLoadErrorCallbacks.at(-1)
    fireEvent.click(screen.getByRole('button', { name: '模拟 PDF 加载失败' }))
    await screen.findByTitle('课件预览')

    view.rerender(<FilePreview title="课件预览" source="/broken-b.pdf" fileName="课程讲义.pdf" />)
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))
    const sourceBNativePreview = await screen.findByTitle('课件预览')
    act(() => delayedSourceAFailure?.(new Error('delayed source A failure')))
    expect(screen.getByTitle('课件预览')).toBe(sourceBNativePreview)

    view.rerender(<FilePreview title="课件预览" source="/broken-a.pdf" fileName="课程讲义.pdf" />)
    expect(await screen.findByTestId('pdf-document')).toBeTruthy()
    expect(screen.queryByTitle('课件预览')).toBeNull()
  })

  it('starts a fresh PDF.js session after a controlled same-source close and reopen', async () => {
    Object.defineProperty(navigator, 'pdfViewerEnabled', {
      configurable: true,
      value: true,
    })
    const preview = (open: boolean) => (
      <FilePreview
        open={open}
        onOpenChange={() => undefined}
        trigger={null}
        title="课件预览"
        source="/broken.pdf"
        fileName="课程讲义.pdf"
      />
    )
    const view = render(preview(true))

    await screen.findByRole('button', { name: '模拟 PDF 加载失败' })
    const delayedLoadFailure = pdfDocumentLoadErrorCallbacks.at(-1)
    fireEvent.click(screen.getByRole('button', { name: '模拟 PDF 加载失败' }))
    await screen.findByTitle('课件预览')

    view.rerender(preview(false))
    view.rerender(preview(true))

    expect(await screen.findByTestId('pdf-document')).toBeTruthy()
    act(() => delayedLoadFailure?.(new Error('delayed load failed')))
    expect(screen.queryByTitle('课件预览')).toBeNull()
  })

  it('skips native preview when the browser does not report PDF support', async () => {
    render(<FilePreview title="课件预览" source="/broken.pdf" fileName="课程讲义.pdf" />)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    fireEvent.click(await screen.findByRole('button', { name: '模拟 PDF 加载失败' }))

    expect(await screen.findByText('PDF 预览加载失败')).toBeTruthy()
    expect(screen.queryByTitle('课件预览')).toBeNull()
    expect(screen.getByRole('button', { name: /下载文件/ })).toBeTruthy()
  })

  it('loads HLS and MP4-family video only after opening and clears errors on source change', async () => {
    const view = render(
      <FilePreview title="视频预览" source="/lesson.MOV?token=1" fileName="课程视频.mov" />
    )

    expect(screen.queryByTestId('video-player')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '预览' }))
    expect((await screen.findByTestId('video-player')).getAttribute('data-source-kind')).toBe('mp4')

    fireEvent.click(screen.getByRole('button', { name: '模拟视频错误' }))
    expect(await screen.findByText('视频预览加载失败')).toBeTruthy()

    view.rerender(<FilePreview title="视频预览" source="/updated.m3u8" fileName="更新视频.m3u8" />)
    expect((await screen.findByTestId('video-player')).getAttribute('data-source-kind')).toBe('hls')
    expect(screen.queryByText('视频预览加载失败')).toBeNull()
  })

  it('shows unsupported feedback without automatically downloading', async () => {
    render(<FilePreview title="附件预览" source="/uploads/archive.zip" fileName="资料.zip" />)

    fireEvent.click(screen.getByRole('button', { name: '预览' }))

    expect(await screen.findByText('暂不支持在线预览')).toBeTruthy()
    expect(fetchedUrl).toBe('')
    expect(windowOpenCalled).toBe(0)
  })

  it('downloads only after the explicit action', async () => {
    render(
      <FilePreview
        title="准考证预览"
        source="/ticket.pdf"
        fileName="张三的准考证"
        trigger={<Button>查看准考证</Button>}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: '查看准考证' }))
    expect(fetchedUrl).toBe('')
    fireEvent.click(await screen.findByRole('button', { name: /下载文件/ }))

    await waitFor(() => {
      expect(fetchedUrl).toBe('/ticket.pdf')
      expect(fetchedCredentials).toBe('include')
      expect(anchorClickCalled).toBe(1)
      expect(clickedDownload).toBe('ticket.pdf')
    })
  })

  it('rejects unsafe sources and unsafe inline unknown files', () => {
    const view = render(
      <FilePreview title="附件预览" source="javascript:alert(1)" fileName="资料.pdf" />
    )
    expect((screen.getByRole('button', { name: '预览' }) as HTMLButtonElement).disabled).toBe(true)

    view.rerender(
      <FilePreview title="附件预览" source="data:text/plain;base64,dGVzdA==" fileName="资料.zip" />
    )
    expect((screen.getByRole('button', { name: '预览' }) as HTMLButtonElement).disabled).toBe(true)
    expect(windowOpenCalled).toBe(0)
  })
})
