import { render } from '../../test/render-with-app'
import '../../index.css'

import { expect, it, describe } from '@rstest/core'
import { page } from '@rstest/browser'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import React from 'react'
import { UploadFormItem } from './upload-form-item'

void React

const createLargeImage = async () => {
  const canvas = document.createElement('canvas')
  canvas.width = 1800
  canvas.height = 1800
  const context = canvas.getContext('2d')
  if (!context) {
    throw new Error('Canvas is unavailable')
  }

  const imageData = context.createImageData(canvas.width, canvas.height)
  let seed = 1
  for (let index = 0; index < imageData.data.length; index += 4) {
    seed = (seed * 16807) % 2147483647
    imageData.data[index] = seed % 256
    imageData.data[index + 1] = (seed >> 8) % 256
    imageData.data[index + 2] = (seed >> 16) % 256
    imageData.data[index + 3] = 255
  }
  context.putImageData(imageData, 0, 0)

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) {
        resolve(result)
      } else {
        reject(new Error('Failed to create image'))
      }
    }, 'image/png')
  })
  return new File([blob], 'large-image.png', { type: 'image/png' })
}

describe('UploadFormItem Browser Mode', () => {
  it('shows field validation with an associated input and clears it after correction', async () => {
    let uploads = 0
    const { container } = render(
      <UploadFormItem
        accept=".pdf"
        uploadFile={async () => {
          uploads += 1
          return '/uploads/corrected.pdf'
        }}
      />
    )
    const input = () => container.querySelector<HTMLInputElement>('input[type="file"]')!
    const select = (file: File) => {
      const transfer = new DataTransfer()
      transfer.items.add(file)
      input().files = transfer.files
      fireEvent.change(input())
    }
    select(new File(['wrong'], 'wrong.txt'))
    const error = await screen.findByRole('alert')
    expect(input().getAttribute('aria-describedby')?.split(' ')).toContain(error.id)
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(uploads).toBe(0)
    select(new File(['valid'], 'corrected.pdf'))
    await waitFor(() => expect(uploads).toBe(1))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('switches mixed accepts from text to card based on returned values and keeps overrides', async () => {
    const uploadFile = async () => '/uploads/file'
    const { rerender } = render(
      <UploadFormItem accept=".pdf,.png" value="/uploads/file.pdf" uploadFile={uploadFile} />
    )

    await waitFor(() => {
      expect(document.querySelector('.ant-upload-list-text')).toBeTruthy()
    })

    rerender(
      <UploadFormItem
        accept=".pdf,.png"
        value="/uploads/IMAGE.PNG?token=1#preview"
        uploadFile={uploadFile}
      />
    )
    await waitFor(() => {
      expect(document.querySelector('.ant-upload-list-picture-card')).toBeTruthy()
    })

    rerender(
      <UploadFormItem
        accept=".pdf,.png"
        maxCount={2}
        multiple
        value={['/uploads/file.pdf', '/uploads/image.png']}
        uploadFile={uploadFile}
      />
    )
    await waitFor(() => {
      expect(document.querySelector('.ant-upload-list-picture-card')).toBeTruthy()
      expect(document.body.textContent).toContain('file.pdf')
    })

    rerender(
      <UploadFormItem
        accept=".pdf,.png"
        displayMode="button"
        value="/uploads/image.png"
        uploadFile={uploadFile}
      />
    )
    await waitFor(() => {
      expect(document.querySelector('.ant-upload-list-text')).toBeTruthy()
    })

    rerender(
      <UploadFormItem
        accept=".pdf"
        displayMode="card"
        value="/uploads/file.pdf"
        uploadFile={uploadFile}
      />
    )
    await waitFor(() => {
      expect(document.querySelector('.ant-upload-list-picture-card')).toBeTruthy()
    })
  })

  it('ignores unsupported files without replacing existing items or calling the adapter', async () => {
    let uploadCount = 0
    const { rerender } = render(
      <UploadFormItem
        accept=".png"
        value="/uploads/existing.png"
        uploadFile={async () => {
          uploadCount += 1
          return '/uploads/new.png'
        }}
      />
    )
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(
      new File(['x'], 'notes.docx', {
        type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      })
    )
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))

    await expect.element(page.getByText('文件格式不支持，请上传 .png 格式文件。')).toBeVisible()
    expect(uploadCount).toBe(0)
    expect(document.body.textContent).not.toContain('notes.docx')
    expect(document.querySelectorAll('.ant-upload-list-item')).toHaveLength(1)
    expect(document.body.innerHTML).toContain('/uploads/existing.png')

    rerender(
      <UploadFormItem
        accept=".pdf"
        uploadFile={async () => {
          uploadCount += 1
          return '/uploads/document.pdf'
        }}
      />
    )
    const pdfInput = document.querySelector('input[type="file"]') as HTMLInputElement
    const pdfTransfer = new DataTransfer()
    pdfTransfer.items.add(new File(['pdf'], 'document.pdf', { type: 'application/pdf' }))
    pdfInput.files = pdfTransfer.files
    pdfInput.dispatchEvent(new Event('change', { bubbles: true }))

    await waitFor(() => expect(uploadCount).toBe(1))
  })

  it('renders the card trigger and tooltip spacing in a real browser', async () => {
    render(
      <UploadFormItem
        accept="image/*"
        tooltip="请上传格式为jpg、jpeg、png格式，大小不超过10MB的文件"
        uploadFile={async () => 'https://oss.example.com/license.png'}
      />
    )

    await expect.element(page.locator('.ax-upload-form-item .ant-upload-select')).toBeVisible()
    await expect
      .element(page.getByText('请上传格式为jpg、jpeg、png格式，大小不超过10MB的文件'))
      .toBeVisible()

    const uploadSelect = document.querySelector('.ax-upload-form-item .ant-upload-select')
    const tooltip = document.querySelector('.mt-2.text-description')
    expect(uploadSelect).toBeTruthy()
    expect(tooltip).toBeTruthy()

    const uploadRect = (uploadSelect as HTMLElement).getBoundingClientRect()
    const tooltipRect = (tooltip as HTMLElement).getBoundingClientRect()

    expect(Math.round(uploadRect.width)).toBe(102)
    expect(Math.round(uploadRect.height)).toBe(102)
    expect(Math.round(tooltipRect.top - uploadRect.bottom)).toBe(8)
    expect(screen.getAllByRole('button', { name: '上传' })).toHaveLength(1)
  })

  it('passes the compressed image to the injected uploader', async () => {
    let uploadedFile: File | undefined
    render(
      <UploadFormItem
        accept="image/*"
        fileSizeLimitMB={20}
        uploadFile={async (file) => {
          uploadedFile = file
          return '/uploads/compressed.jpg'
        }}
      />
    )

    const originalFile = await createLargeImage()
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(originalFile)
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))

    await waitFor(() => expect(uploadedFile).toBeTruthy(), { timeout: 5_000 })
    expect(uploadedFile?.size).toBeLessThan(originalFile.size)
    expect(uploadedFile?.name).toBe('large-image.jpg')
    expect(uploadedFile?.type).toBe('image/jpeg')
  })

  it('uses actual values for mixed display mode and keeps rejected files out of the list', async () => {
    let uploadCount = 0
    const { container, rerender } = render(
      <UploadFormItem
        accept=".pdf,.jpg"
        value="/uploads/manual.pdf"
        uploadFile={async () => {
          uploadCount += 1
          return '/uploads/unexpected.jpg'
        }}
      />
    )

    expect(container.querySelector('.ax-upload-form-item--button')).toBeTruthy()
    rerender(
      <UploadFormItem
        accept=".pdf,.jpg"
        value={['/uploads/manual.pdf', '/uploads/photo.JPG?x=1#preview']}
        uploadFile={async () => '/uploads/photo.jpg'}
      />
    )
    expect(container.querySelector('.ax-upload-form-item--card')).toBeTruthy()

    rerender(
      <UploadFormItem
        accept=".jpg"
        uploadFile={async () => {
          uploadCount += 1
          return '/uploads/unexpected.jpg'
        }}
      />
    )
    const input = container.querySelector('input[type="file"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(new File(['image'], 'rejected.heic', { type: 'image/heic' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))

    await expect.element(page.getByText(/文件格式不支持/)).toBeVisible()
    expect(uploadCount).toBe(0)
    expect(container.textContent).not.toContain('rejected.heic')
  })

  it('keeps the saved single value while a replacement is pending or fails', async () => {
    const changes: Array<string | string[] | undefined> = []
    let rejectUpload!: (error: Error) => void
    render(
      <UploadFormItem
        accept=".pdf"
        value="/uploads/existing.pdf"
        onChange={(value) => changes.push(value)}
        uploadFile={() =>
          new Promise<string>((_resolve, reject) => {
            rejectUpload = reject
          })
        }
      />
    )

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    const transfer = new DataTransfer()
    transfer.items.add(new File(['replacement'], 'replacement.pdf', { type: 'application/pdf' }))
    input.files = transfer.files
    input.dispatchEvent(new Event('change', { bubbles: true }))

    await waitFor(() => expect(rejectUpload).toBeDefined())
    expect(changes).toEqual([])
    rejectUpload(new Error('上传失败'))

    await waitFor(() => {
      expect(changes).toEqual([])
      expect(document.body.textContent).toContain('existing.pdf')
    })
  })
})
