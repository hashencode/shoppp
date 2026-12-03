import React, { useEffect, useRef, useState } from 'react'
import type { AssetReference } from '@shoppp/contracts'
import { Alert, Button, Modal, Space } from 'antd'
import { UploadOutlined } from '@ant-design/icons'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import { uploadThemeMedia } from '../../services/platform/store-identity-media'
import {
  fetchStorefrontCatalogMedia,
  type StorefrontCatalogMedia,
} from '../../services/storefront/api'
import { FilePicker } from '../../shared/components/file-picker'
import { useI18n } from '../../shared/contexts/i18n-context'
import { localizeApiError } from '../../shared/i18n/api-error'
import { CatalogMediaLibrary } from './catalog-media-picker'

void React
let themeImages: Promise<Record<string, string>> | undefined
function imagePaths() {
  themeImages ??= fetch('/theme-editor/_nuxt/theme-images.json')
    .then(async (res) => {
      if (!res.ok) throw new Error('Theme images unavailable')
      return (await res.json()) as Record<string, string>
    })
    .catch((error) => {
      themeImages = undefined
      throw error
    })
  return themeImages
}

type LibraryImage = Pick<StorefrontCatalogMedia, 'key' | 'src' | 'alt' | 'width' | 'height'>

type Props = {
  id: string
  label: string
  value: AssetReference
  defaultValue: AssetReference
  disabled: boolean
  onChange: (value: AssetReference) => void
  onLibraryImageChange?: () => void
}

export function EditorImagePicker({
  id,
  label,
  value,
  defaultValue,
  disabled,
  onChange,
  onLibraryImageChange,
}: Props) {
  const { t } = useI18n()
  const { role, permissions } = useAuth()
  const canSelect =
    hasPermission(role, 'catalog.read', permissions) &&
    hasPermission(role, 'themes.write', permissions)
  const canReadSelection =
    hasPermission(role, 'themes.read', permissions) &&
    (hasPermission(role, 'catalog.read', permissions) ||
      (value.kind === 'catalog' && value.key.startsWith('catalog/theme-media/')))
  const [open, setOpen] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [pending, setPending] = useState<LibraryImage | null>(null)
  const [uploadCount, setUploadCount] = useState(0)
  const [error, setError] = useState<ApiError | null>(null)
  const [thumbnail, setThumbnail] = useState({ key: '', src: '' })
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  const key = value.kind === 'theme' ? value.path : value.kind === 'catalog' ? value.key : value.url
  useEffect(() => {
    let active = true
    if (thumbnail.key === key) return
    const read = async () => {
      const src =
        value.kind === 'theme'
          ? (await imagePaths())[key]
          : value.kind === 'remote'
            ? key
            : canReadSelection
              ? (await fetchStorefrontCatalogMedia({ selectedKey: key, pageSize: 1 })).data.find(
                  (item) => item.key === key
                )?.src
              : undefined
      if (active && (src || (value.kind === 'catalog' && canReadSelection)))
        setThumbnail({ key, src: src ?? '' })
    }
    void read().catch(() => {})
    return () => {
      active = false
    }
  }, [key, value.kind, canReadSelection, thumbnail.key])
  const select = (item: LibraryImage) => {
    setThumbnail({ key: item.key, src: item.src })
    setError(null)
    onChange({
      kind: 'catalog',
      key: item.key,
      alt: item.alt,
      width: item.width,
      height: item.height,
    })
    setOpen(false)
    if (value.kind !== 'catalog' || key !== item.key) onLibraryImageChange?.()
  }
  const upload = async (file: File) => {
    setUploading(true)
    setError(null)
    try {
      const image = await uploadThemeMedia(file)
      if (mounted.current) {
        setPending(image)
        setUploadCount((count) => count + 1)
      }
    } catch (cause) {
      if (mounted.current) setError(normalizeApiError(cause))
    } finally {
      if (mounted.current) setUploading(false)
    }
  }
  const isDefault =
    value.kind === 'theme' && defaultValue.kind === 'theme' && value.path === defaultValue.path
  const uploadButton = (
    <FilePicker
      value={[]}
      displayMode="button"
      disabled={disabled || uploading}
      accept="image/jpeg,image/png,image/webp,image/gif"
      fileSizeLimitMB={10}
      onChange={(files) => {
        if (files[0]) void upload(files[0])
      }}
    >
      <Button loading={uploading} icon={<UploadOutlined aria-hidden />}>
        {t('Upload image')}
      </Button>
    </FilePicker>
  )
  return (
    <Space className="w-full" orientation="vertical">
      <Button
        id={id}
        block
        disabled={disabled}
        className="!h-auto !p-2"
        onClick={() => {
          setPending(null)
          setError(null)
          setOpen(true)
        }}
        aria-label={t('Change {label}', { label })}
      >
        {thumbnail.key === key && thumbnail.src ? (
          <img src={thumbnail.src} alt="" className="h-16 w-24 object-contain" />
        ) : null}
        {t('Change image')}
      </Button>
      {value.kind === 'catalog' && canReadSelection && thumbnail.key === key && !thumbnail.src && (
        <span>{t('Selected resource unavailable')}</span>
      )}
      {!disabled && !isDefault && (
        <Button type="text" size="small" onClick={() => onChange(defaultValue)}>
          {t('Restore default image')}
        </Button>
      )}
      <Modal
        open={open}
        className="theme-editor-media-modal"
        title={t('Choose {label}', { label })}
        width={880}
        centered
        closable={!uploading}
        keyboard={!uploading}
        onCancel={() => {
          if (!uploading) setOpen(false)
        }}
        footer={
          <div className="theme-editor-media-footer">
            {pending && <img className="theme-editor-pending-thumb" src={pending.src} alt="" />}
            <span className="theme-editor-media-selection" title={pending?.alt}>
              {pending?.alt}
            </span>
            <Button disabled={uploading} onClick={() => setOpen(false)}>
              {t('Cancel')}
            </Button>
            <Button
              type="primary"
              disabled={!pending || uploading}
              onClick={() => {
                if (pending) select(pending)
              }}
            >
              {t('Use this image')}
            </Button>
          </div>
        }
        destroyOnHidden
      >
        {error && (
          <Alert
            type="error"
            title={t('Image upload failed')}
            description={localizeApiError(error, t)}
          />
        )}
        {canSelect ? (
          <CatalogMediaLibrary
            toolbarAction={uploadButton}
            refreshKey={uploadCount}
            label={label}
            defaultPageSize={8}
            currentKey={value.kind === 'catalog' ? value.key : undefined}
            selectedKey={pending?.key ?? ''}
            disabled={disabled || uploading}
            onSelect={setPending}
          />
        ) : (
          uploadButton
        )}
      </Modal>
    </Space>
  )
}
