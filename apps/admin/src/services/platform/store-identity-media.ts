import { apiClient } from '../../infrastructure/http/api-client'
import type { ContentMediaAsset } from '../content/api'

const uploadImage = async (
  path: string,
  file: File
): Promise<ContentMediaAsset & { key: string }> => {
  if (
    file.size > 10 * 1024 * 1024 ||
    !['image/png', 'image/jpeg', 'image/webp', 'image/gif'].includes(file.type)
  ) {
    throw Object.assign(new Error(), { code: 'unsupported_brand_image' })
  }
  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw Object.assign(new Error(), { code: 'brand_image_unreadable' })
  }
  const { width, height } = bitmap
  bitmap.close()
  if (width > 16_384 || height > 16_384) {
    throw Object.assign(new Error(), { code: 'invalid_brand_image' })
  }
  const response = await apiClient.post<{ data: ContentMediaAsset & { key: string } }>(path, file, {
    params: { name: file.name, width, height },
    headers: { 'Content-Type': file.type },
  })
  return response.data.data
}

export const uploadStoreIdentityMedia = (file: File) =>
  uploadImage('/admin/settings/store-identity/media', file)
export const uploadThemeMedia = (file: File) =>
  uploadImage('/admin/storefront-experiences/media', file)
