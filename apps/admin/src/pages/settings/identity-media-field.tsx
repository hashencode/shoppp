import { UploadOutlined } from '@ant-design/icons'
import { Alert, Button, Upload } from 'antd'
import React, { useEffect, useRef, useState } from 'react'
import { normalizeApiError } from '../../infrastructure/http/api-client'
import type { ContentMediaAsset } from '../../services/content/api'
import { uploadStoreIdentityMedia } from '../../services/platform/store-identity-media'
import { ContentMediaSelect } from '../../shared/content/content-media-select'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'

void React

export const IdentityMediaField = ({
  writable,
  onUploading,
  ...field
}: Omit<React.ComponentProps<typeof ContentMediaSelect>, 'source'> & {
  writable: boolean
  onUploading: (value: boolean) => void
}) => {
  const { t } = useI18n()
  const [selection, setSelection] = useState<ContentMediaAsset>()
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<ReturnType<typeof normalizeApiError> | null>(null)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const upload = async (file: File) => {
    setError(null)
    setUploading(true)
    onUploading(true)
    try {
      const asset = await uploadStoreIdentityMedia(file)
      if (mounted.current) {
        setSelection(asset)
        field.onChange?.(asset.id)
      }
    } catch (cause) {
      if (mounted.current) setError(normalizeApiError(cause))
    } finally {
      if (mounted.current) {
        setUploading(false)
        onUploading(false)
      }
    }
  }
  return (
    <div>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <ContentMediaSelect {...field} source="identity" initialSelection={selection} />
        </div>
        {writable ? (
          <Upload
            accept="image/png,image/jpeg,image/webp,image/gif"
            disabled={field.disabled}
            showUploadList={false}
            beforeUpload={(file) => {
              void upload(file)
              return false
            }}
          >
            <Button icon={<UploadOutlined />} loading={uploading} disabled={field.disabled}>
              {t('Upload image')}
            </Button>
          </Upload>
        ) : null}
      </div>
      {error ? (
        <Alert
          type="error"
          showIcon
          title={t('Image upload failed')}
          description={localizeApiError(error, t)}
        />
      ) : null}
    </div>
  )
}
