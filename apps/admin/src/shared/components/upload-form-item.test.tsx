<<<<<<< shoppp
import { render } from '../../test/render-with-app'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, rstest } from '@rstest/core'
import { Upload } from 'antd'
||||||| base
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, rstest } from '@rstest/core'
=======
import { act, fireEvent, render, screen, waitFor } from '../../test/render-with-antd-app'
import { describe, expect, it, rstest } from '@rstest/core'
>>>>>>> template
import React, { useState } from 'react'
<<<<<<< shoppp
import { I18nProvider, useI18n, LANGUAGE_STORAGE_KEY } from '../contexts/i18n-context'
import { normalizeUploadUrl, UploadFormItem, type UploadFormItemValue } from './upload-form-item'
||||||| base
import { normalizeUploadUrl, UploadFormItem, type UploadFormItemValue } from './upload-form-item'
=======
import {
  normalizeUploadUrl,
  UploadFormItem,
  type UploadFormItemProps,
  type UploadFormItemValue,
} from './upload-form-item'
>>>>>>> template

void React

<<<<<<< shoppp
afterEach(() => {
  window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
  rstest.restoreAllMocks()
})

||||||| base
=======
const compressorMock = rstest.hoisted(() => ({
  files: [] as File[],
}))

>>>>>>> template
rstest.mock('compressorjs', () => ({
  default: class CompressorMock {
    constructor(
      file: File,
      options?: {
        success?: (result: File | Blob) => void
        error?: (error: Error) => void
      }
    ) {
      compressorMock.files.push(file)
      if (file.name === 'compression-fails.png') {
        options?.error?.(new Error('compression failed'))
        return
      }
      if (file.name === 'animated.gif') {
        throw new Error('GIF should bypass compression')
      }
      if (file.name === 'converted-image.png') {
        options?.success?.(new Blob(['x'], { type: 'image/jpeg' }))
        return
      }
      if (file.name === 'still-large.png') {
        options?.success?.(new Blob(['01234567890123456789'], { type: 'image/png' }))
        return
      }
      options?.success?.(file)
    }
  },
}))

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

const getUploadInput = (container: HTMLElement) => {
  const input = container.querySelector('input[type="file"]') as HTMLInputElement | null
  expect(input).toBeTruthy()
  return input as HTMLInputElement
}

const getUploadSelect = (container: HTMLElement) => {
  const uploadSelect = container.querySelector('.ax-upload-form-item .ant-upload-select')
  expect(uploadSelect).toBeTruthy()
  return uploadSelect as HTMLElement
}

const displayModeScenarios: Array<{
  label: string
  props: Omit<UploadFormItemProps, 'uploadFile'>
  expectedMode: 'button' | 'card'
}> = [
  { label: 'mixed accept without a value', props: { accept: '.pdf,.jpg' }, expectedMode: 'button' },
  {
    label: 'mixed accept with a jpg value',
    props: { accept: '.pdf,.jpg', value: '/uploads/PHOTO.JPG?token=1#preview' },
    expectedMode: 'card',
  },
  {
    label: 'mixed accept with a pdf value',
    props: { accept: '.pdf,.jpg', value: '/uploads/file.pdf' },
    expectedMode: 'button',
  },
  {
    label: 'mixed accept with an image in an array',
    props: {
      accept: '.pdf,.png',
      multiple: true,
      value: ['/uploads/file.pdf', '/uploads/image.png'],
    },
    expectedMode: 'card',
  },
  {
    label: 'mixed accept with an image in a comma value',
    props: { accept: '.pdf,.png', multiple: true, value: '/uploads/file.pdf,/uploads/image.png' },
    expectedMode: 'card',
  },
  {
    label: 'mixed accept with an unknown value',
    props: { accept: '.pdf,.png', value: '/uploads/unknown' },
    expectedMode: 'button',
  },
  {
    label: 'image accept with an unknown value',
    props: { accept: '.png,image/jpeg', value: '/uploads/unknown' },
    expectedMode: 'card',
  },
  {
    label: 'explicit button with an image value',
    props: { accept: '.pdf,.jpg', displayMode: 'button', value: '/uploads/photo.jpg' },
    expectedMode: 'button',
  },
  {
    label: 'legacy text list with an image value',
    props: { accept: '.pdf,.jpg', listType: 'text', value: '/uploads/photo.jpg' },
    expectedMode: 'button',
  },
  {
    label: 'explicit card with a pdf value',
    props: { accept: '.pdf', displayMode: 'card', value: '/uploads/file.pdf' },
    expectedMode: 'card',
  },
]

const acceptedFileScenarios: Array<{
  label: string
  accept: UploadFormItemProps['accept']
  fileName: string
  fileType: string
}> = [
  { label: 'empty accept', accept: '', fileName: 'anything.bin', fileType: '' },
  {
    label: 'exact mime',
    accept: 'application/pdf',
    fileName: 'document.bin',
    fileType: 'application/pdf',
  },
  { label: 'wildcard mime', accept: 'image/*', fileName: 'image.bin', fileType: 'image/jpeg' },
  {
    label: 'extension with empty mime',
    accept: '.pdf,application/pdf',
    fileName: 'fallback.pdf',
    fileType: '',
  },
  {
    label: 'object accept format',
    accept: { format: '.pdf' },
    fileName: 'object.pdf',
    fileType: '',
  },
]

describe('UploadFormItem', () => {
  it('defaults to an image-only card upload', () => {
    const uploadFile = async () => '/uploads/file'
    const { container } = render(<UploadFormItem uploadFile={uploadFile} uploadText="选择图片" />)

    expect(getUploadInput(container).accept).toBe('.jpg,.jpeg,.png')
    expect(container.querySelector('.ax-upload-form-item--card')).toBeTruthy()
    expect(container.querySelector('.ant-upload-list-picture-card')).toBeTruthy()
<<<<<<< shoppp
    expect(getUploadInput(container).accept).toBe('.jpg,image/png')
||||||| base
=======
    expect(container.querySelector('[aria-label="上传"]')).toBeTruthy()
    expect(container.textContent).not.toContain('选择图片')
  })
>>>>>>> template

  it.each(displayModeScenarios)('$label', ({ props, expectedMode }) => {
    const { container } = render(
      <UploadFormItem {...props} uploadFile={async () => '/uploads/file'} />
    )
    expect(container.querySelector(`.ax-upload-form-item--${expectedMode}`)).toBeTruthy()
  })

  it.each(acceptedFileScenarios)('accepts $label', async ({ accept, fileName, fileType }) => {
    let uploadedFile: File | undefined
    const { container } = render(
      <UploadFormItem
        accept={accept}
        uploadFile={async (file) => {
          uploadedFile = file
          return `/uploads/${file.name}`
        }}
      />
    )
    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['x'], fileName, { type: fileType })] },
    })
    await waitFor(() => expect(uploadedFile?.name).toBe(fileName))
  })

  it('rejects unsupported candidates without mutating the controlled upload state', async () => {
    compressorMock.files = []
    const uploadFile = rstest.fn(async () => '/uploads/new.png')
    const onChange = rstest.fn()
    const beforeUpload = rstest.fn(async (file: File) => file)
    const { container } = render(
      <UploadFormItem
        accept=".pdf"
        value="/uploads/existing.pdf"
        beforeUpload={beforeUpload}
        uploadFile={uploadFile}
        onChange={onChange}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['x'], 'notes.png', { type: 'image/png' })] },
    })

    await waitFor(() => expect(beforeUpload).toHaveBeenCalledTimes(1))
    const error = await screen.findByRole('alert')
    expect(error.textContent).toBe('文件格式不支持，请上传 .pdf 格式的文件。')
    expect(getUploadInput(container).getAttribute('aria-invalid')).toBe('true')
    expect(getUploadInput(container).getAttribute('aria-describedby')).toContain(error.id)
    expect(container.querySelector('.ant-message')).toBeNull()
    expect(compressorMock.files).toEqual([])
    expect(uploadFile).not.toHaveBeenCalled()
    expect(onChange).not.toHaveBeenCalled()
    expect(container.textContent).not.toContain('notes.png')
    expect(container.innerHTML).toContain('/uploads/existing.pdf')

    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['valid'], 'corrected.pdf', { type: 'application/pdf' })] },
    })
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(getUploadInput(container).getAttribute('aria-invalid')).not.toBe('true')
  })

  it('validates the candidate returned by external beforeUpload without renaming blobs', async () => {
    const uploadedFiles: File[] = []
    const uploadFile = async (file: File) => {
      uploadedFiles.push(file)
      return `/uploads/${file.name}`
    }
    const source = new File(['heic'], 'photo.heic', { type: 'image/heic' })
    const { container, rerender } = render(
      <UploadFormItem
        beforeUpload={() => new File(['jpg'], 'photo.jpg', { type: 'image/jpeg' })}
        uploadFile={uploadFile}
      />
    )

    fireEvent.change(getUploadInput(container), { target: { files: [source] } })
    await waitFor(() => expect(uploadedFiles[0]?.name).toBe('photo.jpg'))
    expect(uploadedFiles[0]?.type).toBe('image/jpeg')

    rerender(
      <UploadFormItem
<<<<<<< shoppp
        accept=".pdf,.jpg"
        value={['/uploads/manual.pdf', '/uploads/photo.JPG?x=1#preview']}
        uploadFile={uploadFile}
      />
    )
    expect(container.querySelector('.ax-upload-form-item--card')).toBeTruthy()

    rerender(
      <UploadFormItem
        accept=".pdf,.jpg"
        maxCount={2}
        value="/uploads/manual.pdf,/uploads/photo.PNG?x=1#preview"
||||||| base
        accept=".jpg"
        displayMode="button"
=======
        beforeUpload={() => new Blob(['jpg'], { type: 'image/jpeg' })}
>>>>>>> template
        uploadFile={uploadFile}
      />
    )
<<<<<<< shoppp
    expect(container.querySelector('.ax-upload-form-item--card')).toBeTruthy()

    rerender(<UploadFormItem accept=".jpg" displayMode="button" uploadFile={uploadFile} />)
    expect(container.querySelector('.ax-upload-form-item--button')).toBeTruthy()

    rerender(<UploadFormItem accept=".pdf" listType="picture-card" uploadFile={uploadFile} />)
    expect(container.querySelector('.ax-upload-form-item--card')).toBeTruthy()
  })

  it('defaults to images and validates the transformed candidate before uploading', async () => {
    const uploaded: File[] = []
    const { container, rerender } = render(
      <UploadFormItem
        beforeUpload={() =>
          new File(['image'], 'converted.jpg', { type: 'image/jpeg', lastModified: 123 })
        }
        uploadFile={async (file) => {
          uploaded.push(file)
          return '/uploads/converted.jpg'
        }}
      />
    )

    expect(getUploadInput(container).accept).toBe('.jpg,.jpeg,.png')
    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['image'], 'source.heic', { type: 'image/heic' })] },
    })
    await waitFor(() => expect(uploaded[0]?.name).toBe('converted.jpg'))
    expect(uploaded[0]?.lastModified).toBe(123)

    rerender(
      <UploadFormItem
        accept=".jpg"
        beforeUpload={() => new Blob(['image'], { type: 'image/jpeg' })}
        uploadFile={async (file) => {
          uploaded.push(file)
          return '/uploads/unexpected.jpg'
        }}
      />
    )
    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['image'], 'source.heic', { type: 'image/heic' })] },
    })
    await waitFor(() => expect(document.body.textContent).toContain('文件格式不支持'))
    expect(uploaded).toHaveLength(1)
    expect(container.textContent).not.toContain('source.heic')
  })

  it('preserves external rejections and reports its own rejection exactly once without side effects', async () => {
    const externalResults: Array<boolean | string> = []
    let uploadCount = 0
    let changeCount = 0
    const { container, rerender } = render(
      <UploadFormItem
        multiple
        maxCount={2}
        beforeUpload={(file) => {
          const result = file.name === 'ignored.png' ? Upload.LIST_IGNORE : false
          externalResults.push(result)
          return result
        }}
        uploadFile={async () => {
          uploadCount += 1
          return '/uploads/unexpected.png'
        }}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: {
        files: [
          new File(['a'], 'ignored.png', { type: 'image/png' }),
          new File(['b'], 'blocked.png', { type: 'image/png' }),
        ],
      },
    })
    await waitFor(() => expect(externalResults).toEqual([Upload.LIST_IGNORE, false]))
    expect(document.querySelectorAll('.ant-message-notice')).toHaveLength(0)

    rerender(
      <UploadFormItem
        accept=".jpg"
        value="/uploads/existing.jpg"
        uploadFile={async () => {
          uploadCount += 1
          return '/uploads/unexpected.jpg'
        }}
        onChange={() => {
          changeCount += 1
        }}
      />
    )
    await waitFor(() =>
      expect(container.querySelector('a[href="/uploads/existing.jpg"]')).toBeTruthy()
    )
    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['image'], 'rejected.heic', { type: 'image/heic' })] },
    })
    await waitFor(() =>
      expect(container.querySelector('[role="alert"]')?.textContent).toContain('文件格式不支持')
    )
    expect(document.querySelectorAll('.ant-message-notice')).toHaveLength(0)
    expect(uploadCount).toBe(0)
    expect(changeCount).toBe(0)
    expect(container.querySelector('a[href="/uploads/existing.jpg"]')).toBeTruthy()
    expect(container.textContent).not.toContain('rejected.heic')
||||||| base
    expect(container.querySelector('.ax-upload-form-item--button')).toBeTruthy()
=======
    fireEvent.change(getUploadInput(container), { target: { files: [source] } })
    expect(
      await screen.findByText('文件格式不支持，请上传 .jpg、.jpeg、.png 格式的文件。')
    ).toBeTruthy()
    expect(uploadedFiles).toHaveLength(1)

    const rejectedHook = rstest.fn(() => false as const)
    const errorMessageCount = screen.getAllByText(/文件格式不支持/).length
    rerender(<UploadFormItem beforeUpload={rejectedHook} uploadFile={uploadFile} />)
    fireEvent.change(getUploadInput(container), { target: { files: [source] } })
    await waitFor(() => expect(rejectedHook).toHaveBeenCalledTimes(1))
    expect(uploadedFiles).toHaveLength(1)
    expect(screen.getAllByText(/文件格式不支持/)).toHaveLength(errorMessageCount)
>>>>>>> template
  })

  it('compresses supported images and aligns the filename with the output mime type', async () => {
    let uploadedFile: File | undefined
    const { container } = render(
      <UploadFormItem
        accept="image/*"
        uploadFile={async (file) => {
          uploadedFile = file
          return '/uploads/converted.jpg'
        }}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: {
        files: [
          new File(['uncompressed'], 'converted-image.png', {
            type: 'image/png',
          }),
        ],
      },
    })

    await waitFor(() => expect(uploadedFile).toBeTruthy())
    expect(uploadedFile?.name).toBe('converted-image.jpg')
    expect(uploadedFile?.type).toBe('image/jpeg')
    expect(uploadedFile?.size).toBe(1)
  })

  it('bypasses GIF compression and blocks upload on compression failures or oversized results', async () => {
    const uploadedFiles: File[] = []
    const { container } = render(
      <UploadFormItem
        accept="image/*"
        fileSizeLimitMB={0.00001}
        maxCount={3}
        multiple
        uploadFile={async (file) => {
          uploadedFiles.push(file)
          return `/uploads/${file.name}`
        }}
      />
    )
    const gif = new File(['x'], 'animated.gif', { type: 'image/gif' })

    fireEvent.change(getUploadInput(container), { target: { files: [gif] } })
    await waitFor(() => expect(uploadedFiles).toEqual([gif]))

    fireEvent.change(getUploadInput(container), {
      target: {
        files: [
          new File(['x'], 'compression-fails.png', { type: 'image/png' }),
          new File(['x'], 'still-large.png', { type: 'image/png' }),
        ],
      },
    })

    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(uploadedFiles).toEqual([gif])
  })

  it('normalizes host-only upload urls for preview display', () => {
    expect(normalizeUploadUrl('oss.example.com/license.png')).toBe(
      'https://oss.example.com/license.png'
    )
    expect(normalizeUploadUrl('//oss.example.com/license.png')).toBe(
      'https://oss.example.com/license.png'
    )
    expect(normalizeUploadUrl('/uploads/license.png')).toBe('/uploads/license.png')
    expect(normalizeUploadUrl('uploads/license.png')).toBe('uploads/license.png')
  })

  it('delegates non-image preview to FilePreview instead of opening the file directly', async () => {
    const openSpy = rstest.spyOn(window, 'open')
    const { container } = render(
      <UploadFormItem
        accept=".pdf"
        readonly
        value="/uploads/existing.pdf"
        uploadFile={async () => '/uploads/next.pdf'}
      />
    )

    const previewTrigger = container.querySelector('.ant-upload-list-item-name')
    expect(previewTrigger).toBeTruthy()
    fireEvent.click(previewTrigger as HTMLElement)

    expect(await screen.findByRole('dialog', { name: '文件预览' })).toBeTruthy()
    expect(openSpy).not.toHaveBeenCalled()
    openSpy.mockRestore()
  })

  it('renders tooltip with upload spacing in button mode', () => {
    const tooltip = '请上传格式为jpg、jpeg、png格式，大小不超过10MB的文件'
    const { container } = render(
<<<<<<< shoppp
      <UploadFormItem
        displayMode="button"
        tooltip={tooltip}
        uploadFile={async () => 'https://oss.example.com/license.png'}
      />
||||||| base
      <UploadFormItem tooltip={tooltip} uploadFile={async () => 'https://oss.example.com/license.png'} />
=======
      <UploadFormItem
        accept=".pdf,.png"
        tooltip={tooltip}
        uploadFile={async () => 'https://oss.example.com/license.png'}
      />
>>>>>>> template
    )

    const hint = screen.getByText(tooltip)
    expect(hint.className.split(/\s+/)).toContain('mt-2')
    expect(hint.className.split(/\s+/)).toContain('text-description')
    expect(container.querySelector('.ax-upload-form-item')?.nextElementSibling).toBe(hint)
    expect(screen.getByRole('button', { name: '上传文件' })).toBeTruthy()
  })

  it('writes uploaded url when upload succeeds', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    let uploadedFileName = ''
    const uploadFile = async (file: File) => {
      uploadedFileName = file.name
      return 'https://oss.example.com/license.png'
    }

    const { container } = render(
      <UploadFormItem
        value="/uploads/existing.pdf"
        uploadFile={uploadFile}
        onChange={(nextValue) => changes.push(nextValue)}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: {
        files: [new File(['image'], 'license.png', { type: 'image/png' })],
      },
    })

    await waitFor(() => {
      expect(changes).toEqual([undefined, 'https://oss.example.com/license.png'])
    })
    expect(uploadedFileName).toBe('license.png')
  })

  it('temporarily clears and restores the current single value when replacement fails', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    let rejectUpload: ((error: Error) => void) | undefined
    const uploadFile = () =>
      new Promise<string>((_, reject) => {
        rejectUpload = reject
      })

    const { container } = render(
      <UploadFormItem
        value="/uploads/existing.pdf"
        uploadFile={uploadFile}
        onChange={(nextValue) => changes.push(nextValue)}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: {
        files: [new File(['image'], 'license.png', { type: 'image/png' })],
      },
    })

    await waitFor(() => {
      expect(rejectUpload).toBeTruthy()
      expect(container.querySelector('.ant-upload-list-item-uploading')).toBeTruthy()
    })

    rejectUpload?.(new Error('上传失败'))

    await waitFor(() => {
      expect(container.textContent).toContain('existing.pdf')
    })
    expect(changes).toEqual([undefined, '/uploads/existing.pdf'])
  })

  it('restores the last stable single file after consecutive replacement failures', async () => {
    const pending = new Map<string, { reject: (error: Error) => void }>()
    const uploadFile = (file: File) =>
      new Promise<string>((_resolve, reject) => pending.set(file.name, { reject }))
    const { container } = render(
      <UploadFormItem
        accept=".pdf"
        listType="picture-card"
        value="/uploads/existing.pdf"
        uploadFile={uploadFile}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['a'], 'a.pdf', { type: 'application/pdf' })] },
    })
    await waitFor(() => expect(pending.has('a.pdf')).toBe(true))
    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['b'], 'b.pdf', { type: 'application/pdf' })] },
    })
    await waitFor(() => expect(pending.has('b.pdf')).toBe(true))

    await act(async () => {
      pending.get('a.pdf')?.reject(new Error('a failed'))
      await Promise.resolve()
      pending.get('b.pdf')?.reject(new Error('b failed'))
      await Promise.resolve()
    })

    await waitFor(() => expect(container.textContent).toContain('existing.pdf'))
  })

  it('keeps the stable file when a controlled parent accepts replacement clear events', async () => {
    const pending = new Map<string, { reject: (error: Error) => void }>()
    const uploadFile = (file: File) =>
      new Promise<string>((_resolve, reject) => pending.set(file.name, { reject }))
    const Wrapper = () => {
      const [value, setValue] = useState<UploadFormItemValue | undefined>('/uploads/existing.pdf')
      return (
        <UploadFormItem
          accept=".pdf"
          listType="picture-card"
          value={value}
          onChange={setValue}
          uploadFile={uploadFile}
        />
      )
    }
    const { container } = render(<Wrapper />)

    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['a'], 'a.pdf', { type: 'application/pdf' })] },
    })
    await waitFor(() => expect(pending.has('a.pdf')).toBe(true))
    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['b'], 'b.pdf', { type: 'application/pdf' })] },
    })
    await waitFor(() => expect(pending.has('b.pdf')).toBe(true))

    await act(async () => {
      pending.get('a.pdf')?.reject(new Error('a failed'))
      await Promise.resolve()
      pending.get('b.pdf')?.reject(new Error('b failed'))
      await Promise.resolve()
    })

    await waitFor(() => expect(container.textContent).toContain('existing.pdf'))
  })

  it('keeps both files when concurrent uploads finish out of order', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    const pending = new Map<string, (url: string) => void>()
    const uploadFile = (file: File) =>
      new Promise<string>((resolve) => pending.set(file.name, resolve))
    const Wrapper = () => {
      const [value, setValue] = useState<string[]>([])
      return (
        <UploadFormItem
          accept=".pdf"
          multiple
          maxCount={2}
          value={value}
          uploadFile={uploadFile}
          onChange={(nextValue) => {
            changes.push(nextValue)
            if (Array.isArray(nextValue)) setValue(nextValue)
          }}
        />
      )
    }
    const { container } = render(<Wrapper />)

    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')] },
    })
    await waitFor(() => expect(pending.size).toBe(2))
    pending.get('b.pdf')?.('/uploads/b.pdf')
    pending.get('a.pdf')?.('/uploads/a.pdf')

    await waitFor(() =>
      expect([...(changes.at(-1) as string[])].sort()).toEqual(['/uploads/a.pdf', '/uploads/b.pdf'])
    )
  })

  it('does not roll back a successful sibling when another concurrent upload fails', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    const pending = new Map<
      string,
      { resolve: (url: string) => void; reject: (error: Error) => void }
    >()
    const uploadFile = (file: File) =>
      new Promise<string>((resolve, reject) => pending.set(file.name, { resolve, reject }))
    const { container } = render(
      <UploadFormItem
        accept=".pdf"
        multiple
        maxCount={2}
        uploadFile={uploadFile}
        onChange={(value) => changes.push(value)}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: { files: [new File(['a'], 'a.pdf'), new File(['b'], 'b.pdf')] },
    })
    await waitFor(() => expect(pending.size).toBe(2))
    pending.get('a.pdf')?.resolve('/uploads/a.pdf')
    pending.get('b.pdf')?.reject(new Error('b failed'))

    await waitFor(() => expect(changes.at(-1)).toEqual(['/uploads/a.pdf']))
  })

  it('keeps an external controlled value authoritative while an upload is pending', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    let resolveUpload: ((url: string) => void) | undefined
    const uploadFile = () =>
      new Promise<string>((resolve) => {
        resolveUpload = resolve
      })
    const Wrapper = () => {
      const [value, setValue] = useState<string[]>([])
      return (
        <>
          <button type="button" onClick={() => setValue(['/uploads/external.pdf'])}>
            外部更新
          </button>
          <UploadFormItem
            accept=".pdf"
            multiple
            maxCount={2}
            value={value}
            uploadFile={uploadFile}
            onChange={(nextValue) => {
              changes.push(nextValue)
              if (Array.isArray(nextValue)) setValue(nextValue)
            }}
          />
        </>
      )
    }
    const { container } = render(<Wrapper />)

    fireEvent.change(getUploadInput(container), { target: { files: [new File(['a'], 'a.pdf')] } })
    await waitFor(() => expect(resolveUpload).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: '外部更新' }))
    resolveUpload?.('/uploads/a.pdf')

    await waitFor(() => expect(container.textContent).toContain('external.pdf'))
    expect(changes).toEqual([])
  })

  it('does not restore a removed in-flight file after its upload succeeds', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    let resolveUpload: ((url: string) => void) | undefined
    const uploadFile = () =>
      new Promise<string>((resolve) => {
        resolveUpload = resolve
      })
    const { container } = render(
      <UploadFormItem
        accept=".pdf"
        multiple
        maxCount={2}
        uploadFile={uploadFile}
        onChange={(value) => changes.push(value)}
        itemRender={(_, __, ___, actions) => (
          <button type="button" onClick={actions.remove}>
            移除上传文件
          </button>
        )}
      />
    )

    fireEvent.change(getUploadInput(container), { target: { files: [new File(['a'], 'a.pdf')] } })
    fireEvent.click(await screen.findByRole('button', { name: '移除上传文件' }))
    await waitFor(() => expect(changes.at(-1)).toEqual([]))

    resolveUpload?.('/uploads/a.pdf')
    await waitFor(() => expect(getUploadSelect(container)).toBeTruthy())
    expect(container.textContent).not.toContain('a.pdf')
    expect(changes.at(-1)).toEqual([])
  })

  it('does not emit a late upload result after unmount', async () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    let resolveUpload: ((url: string) => void) | undefined
    const uploadFile = () =>
      new Promise<string>((resolve) => {
        resolveUpload = resolve
      })
    const { container, unmount } = render(
      <UploadFormItem
        accept=".pdf"
        uploadFile={uploadFile}
        onChange={(value) => changes.push(value)}
      />
    )

    fireEvent.change(getUploadInput(container), { target: { files: [new File(['a'], 'a.pdf')] } })
    await waitFor(() => expect(resolveUpload).toBeTruthy())
    unmount()
    await act(async () => {
      resolveUpload?.('/uploads/a.pdf')
      await Promise.resolve()
    })

    expect(changes).toEqual([undefined])
  })

  it('rejects files over size limit before calling upload', () => {
    const changes: Array<UploadFormItemValue | undefined> = []
    let uploadCount = 0
    const uploadFile = async () => {
      uploadCount += 1
      return 'https://oss.example.com/large.png'
    }

    const { container } = render(
      <UploadFormItem
        fileSizeLimitMB={0.000001}
        uploadFile={uploadFile}
        onChange={(nextValue) => changes.push(nextValue)}
      />
    )

    fireEvent.change(getUploadInput(container), {
      target: {
        files: [new File(['larger-than-limit'], 'large.png', { type: 'image/png' })],
      },
    })

    expect(uploadCount).toBe(0)
    expect(changes.length).toBe(0)
  })

  it('keeps disabled upload control when readonly value is missing', () => {
    const { container } = render(
      <UploadFormItem readonly uploadFile={async () => 'https://oss.example.com/next.png'} />
    )

    expect(getUploadSelect(container).className).toContain('ant-upload-disabled')
    const input = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(input?.disabled).toBe(true)
  })

  it('disables mutation controls in readonly mode when value exists', () => {
    const { container } = render(
      <UploadFormItem
        readonly
        value="oss.example.com/existing.png"
        uploadFile={async () => 'https://oss.example.com/next.png'}
      />
    )

    expect(container.querySelector('.ax-upload-form-item')).toBeTruthy()
    const input = container.querySelector('input[type="file"]') as HTMLInputElement | null
    expect(input?.disabled).toBe(true)
    expect(container.innerHTML).toContain('https://oss.example.com/existing.png')
  })
})
<<<<<<< shoppp

it('retains and translates inline validation feedback without uploading or changing its value', async () => {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'zh-CN')
  const upload = rstest.fn(async () => '/unused')
  const changed = rstest.fn()
  const Switch = () => {
    const { setLocale } = useI18n()
    return <button onClick={() => setLocale('en-US')}>English</button>
  }
  const { container } = render(
    <I18nProvider>
      <UploadFormItem
        accept=".pdf"
        value="/files/kept.pdf"
        uploadFile={upload}
        onChange={changed}
      />
      <Switch />
    </I18nProvider>
  )
  fireEvent.change(getUploadInput(container), { target: { files: [new File(['bad'], 'bad.txt')] } })
  await waitFor(() =>
    expect(container.querySelector('[role="alert"]')?.textContent).toBe(
      '文件格式不支持，请上传 .pdf 格式文件。'
    )
  )
  const error = container.querySelector('[role="alert"]')!
  expect(
    container.querySelector('[aria-invalid="true"]')?.getAttribute('aria-describedby')
  ).toContain(error.id)
  fireEvent.click(screen.getByRole('button', { name: 'English' }))
  expect(error.textContent).toBe('Unsupported file format. Upload .pdf files.')
  expect(screen.getByText('kept.pdf')).toBeTruthy()
  expect(upload).not.toHaveBeenCalled()
  expect(changed).not.toHaveBeenCalled()
  window.localStorage.removeItem(LANGUAGE_STORAGE_KEY)
})

it('uses the latest language for an async upload failure without repeating the upload', async () => {
  window.localStorage.setItem(LANGUAGE_STORAGE_KEY, 'en-US')
  let reject!: (error: Error) => void
  const pending = new Promise<string>((_resolve, fail) => {
    reject = fail
  })
  const upload = rstest.fn(() => pending)
  const changed = rstest.fn()
  const Switch = () => {
    const { setLocale } = useI18n()
    return <button onClick={() => setLocale('zh-CN')}>中文</button>
  }
  const { container } = render(
    <I18nProvider>
      <UploadFormItem accept=".pdf" uploadFile={upload} onChange={changed} />
      <Switch />
    </I18nProvider>
  )
  fireEvent.change(getUploadInput(container), {
    target: { files: [new File(['pdf'], 'manual.pdf')] },
  })
  await waitFor(() => expect(upload).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('button', { name: '中文' }))
  await act(async () => reject(new Error('private backend detail')))
  await screen.findByText('上传失败，请稍后重试。')
  expect(screen.queryByText('Upload failed. Please try again later.')).toBeNull()
  expect(upload).toHaveBeenCalledTimes(1)
  expect(changed).not.toHaveBeenCalled()
})

it.each(['*', '*/*', 'image/*'])(
  'retains local %s acceptance for a filename with empty MIME',
  async (accept) => {
    const upload = rstest.fn(async () => '//cdn.example.test/photo.JPG')
    const file = new File(['image-bytes'], 'photo.JPG')
    const changed = rstest.fn()
    const { container } = render(
      <UploadFormItem accept={accept} uploadFile={upload} onChange={changed} />
    )
    fireEvent.change(getUploadInput(container), { target: { files: [file] } })
    await waitFor(() => expect(upload).toHaveBeenCalledExactlyOnceWith(file))
    expect(changed).toHaveBeenCalledExactlyOnceWith('https://cdn.example.test/photo.JPG')
  }
)

it.each(['invalid-first', 'valid-first', 'oversized-first'] as const)(
  'keeps rejected sibling feedback (%s) after a valid item completes and clears it on correction',
  async (order) => {
    const uploadFile = rstest.fn(async (file: File) => `/uploads/${file.name}`)
    const { container } = render(
      <UploadFormItem multiple maxCount={3} accept=".pdf" uploadFile={uploadFile} />
    )
    const input = () => container.querySelector<HTMLInputElement>('input[type="file"]')!
    const rejected =
      order === 'oversized-first'
        ? new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'rejected.pdf')
        : new File(['wrong'], 'rejected.txt')
    const accepted = new File(['good'], 'accepted.pdf')
    fireEvent.change(input(), {
      target: { files: order === 'valid-first' ? [accepted, rejected] : [rejected, accepted] },
    })
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(container.querySelector('.ant-upload-list-item-done')).toBeTruthy())
    expect(uploadFile.mock.calls[0][0].name).toBe('accepted.pdf')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toContain(
      order === 'oversized-first' ? '10' : '.pdf'
    )
    fireEvent.change(input(), { target: { files: [new File(['corrected'], 'corrected.pdf')] } })
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  }
)

it('keeps newer rejection feedback when an older selection finishes preprocessing', async () => {
  let finishValidation!: (value: boolean) => void
  const pendingValidation = new Promise<boolean>((resolve) => {
    finishValidation = resolve
  })
  const uploadFile = rstest.fn(async (file: File) => `/uploads/${file.name}`)
  const { container } = render(
    <UploadFormItem
      multiple
      maxCount={3}
      accept=".pdf"
      uploadFile={uploadFile}
      beforeUpload={(file) => (file.name === 'slow.pdf' ? pendingValidation : true)}
    />
  )
  const input = () => container.querySelector<HTMLInputElement>('input[type="file"]')!
  fireEvent.change(input(), { target: { files: [new File(['slow'], 'slow.pdf')] } })
  fireEvent.change(input(), { target: { files: [new File(['wrong'], 'rejected.txt')] } })
  await screen.findByRole('alert')
  await act(async () => finishValidation(true))
  await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(container.querySelector('.ant-upload-list-item-done')).toBeTruthy())
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain('.pdf')
})
||||||| base
=======

it.each(['invalid-first', 'valid-first', 'oversized-first'] as const)(
  'keeps rejected sibling feedback (%s) after a valid item completes and clears it on correction',
  async (order) => {
    const uploadFile = rstest.fn(async (file: File) => `/uploads/${file.name}`)
    const { container } = render(
      <UploadFormItem multiple maxCount={3} accept=".pdf" uploadFile={uploadFile} />
    )
    const input = () => container.querySelector<HTMLInputElement>('input[type="file"]')!
    const rejected =
      order === 'oversized-first'
        ? new File([new Uint8Array(10 * 1024 * 1024 + 1)], 'rejected.pdf')
        : new File(['wrong'], 'rejected.txt')
    const accepted = new File(['good'], 'accepted.pdf')
    fireEvent.change(input(), {
      target: { files: order === 'valid-first' ? [accepted, rejected] : [rejected, accepted] },
    })
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(container.querySelector('.ant-upload-list-item-done')).toBeTruthy())
    expect(uploadFile.mock.calls[0][0].name).toBe('accepted.pdf')
    expect(screen.getAllByRole('alert')).toHaveLength(1)
    expect(screen.getByRole('alert').textContent).toContain(
      order === 'oversized-first' ? '10' : '.pdf'
    )
    fireEvent.change(input(), { target: { files: [new File(['corrected'], 'corrected.pdf')] } })
    await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
  }
)

it('keeps newer rejection feedback when an older selection finishes preprocessing', async () => {
  let finishValidation!: (value: boolean) => void
  const pendingValidation = new Promise<boolean>((resolve) => {
    finishValidation = resolve
  })
  const uploadFile = rstest.fn(async (file: File) => `/uploads/${file.name}`)
  const { container } = render(
    <UploadFormItem
      multiple
      maxCount={3}
      accept=".pdf"
      uploadFile={uploadFile}
      beforeUpload={(file) => (file.name === 'slow.pdf' ? pendingValidation : true)}
    />
  )
  const input = () => container.querySelector<HTMLInputElement>('input[type="file"]')!
  fireEvent.change(input(), { target: { files: [new File(['slow'], 'slow.pdf')] } })
  fireEvent.change(input(), { target: { files: [new File(['wrong'], 'rejected.txt')] } })
  await screen.findByRole('alert')
  await act(async () => finishValidation(true))
  await waitFor(() => expect(uploadFile).toHaveBeenCalledTimes(1))
  await waitFor(() => expect(container.querySelector('.ant-upload-list-item-done')).toBeTruthy())
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  expect(screen.getByRole('alert').textContent).toContain('.pdf')
})
>>>>>>> template
