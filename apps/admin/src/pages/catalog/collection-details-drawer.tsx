import { Button, Descriptions, Drawer, Space, Typography } from 'antd'
import dayjs from 'dayjs'
import React, { useEffect, useState } from 'react'
import type { CatalogCollection } from '../../services/catalog/api'
import { fetchContentMedia, type ContentMediaAsset } from '../../services/content/api'
import { useI18n } from '../../shared/contexts/i18n-context'

export function CollectionVersionDetails({ collection }: { collection: CatalogCollection }) {
  const { t } = useI18n()
  const { candidate, version } = collection
  return (
    <details>
      <summary>{t('Collection version details')}</summary>
      <Space orientation="vertical">
        <span>{t('Saved Collection version {version}', { version })}</span>
        {candidate.candidateReleaseId && <span>{t('Included in a store preview.')}</span>}
        {candidate.liveReleaseId ? (
          <span>{t('This version was included in a deployed storefront version.')}</span>
        ) : candidate.liveStaleCause ? (
          <span>{t('A deployed storefront version used an earlier source version.')}</span>
        ) : null}
      </Space>
    </details>
  )
}

function CollectionCover({ id }: { id: string }) {
  const { t } = useI18n()
  const [asset, setAsset] = useState<ContentMediaAsset | null>()
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    void fetchContentMedia('', 'collection', 1, id, 1).then(
      (items) => {
        if (active) setAsset(items.find((item) => item.id === id) ?? null)
      },
      () => {
        if (active) setAsset(null)
      }
    )
    return () => {
      active = false
    }
  }, [id, attempt])
  if (asset === undefined) return <span>{t('Loading…')}</span>
  if (!asset) {
    return (
      <Space>
        {t('Selected image unavailable')}
        <Button
          size="small"
          onClick={() => {
            setAsset(undefined)
            setAttempt((current) => current + 1)
          }}
        >
          {t('Retry')}
        </Button>
      </Space>
    )
  }
  return (
    <img
      className="max-h-36 max-w-full object-contain"
      alt={asset.alt || t('Cover media')}
      src={asset.src}
      onError={() => setAsset(null)}
    />
  )
}

export function CollectionDetailsDrawer({
  collection,
  status,
  onClose,
}: {
  collection: CatalogCollection | null
  status: React.ReactNode
  onClose: () => void
}) {
  const { t } = useI18n()
  return (
    <Drawer size={720} open={!!collection} title={collection?.name} onClose={onClose}>
      {collection && (
        <div className="space-y-6 break-words">
          <Descriptions
            column={1}
            size="small"
            items={[
              { key: 'status', label: t('Status'), children: status },
              { key: 'slug', label: t('URL suffix'), children: collection.slug },
              {
                key: 'updated',
                label: t('Updated'),
                children: dayjs(collection.updatedAt).format('YYYY-MM-DD HH:mm'),
              },
              {
                key: 'cover',
                label: t('Cover media'),
                children: collection.coverAssetId ? (
                  <CollectionCover key={collection.coverAssetId} id={collection.coverAssetId} />
                ) : (
                  '—'
                ),
              },
              {
                key: 'description',
                label: t('Description'),
                children: (
                  <span className="whitespace-pre-wrap">{collection.description || '—'}</span>
                ),
              },
            ]}
          />
          <section>
            <Typography.Title level={5}>{t('Products')}</Typography.Title>
            {collection.products.length ? (
              <ol className="list-decimal space-y-1 pl-6">
                {collection.products.map(({ id, name }) => (
                  <li key={id}>{name}</li>
                ))}
              </ol>
            ) : (
              <Typography.Text type="secondary">
                {t('No products in this collection.')}
              </Typography.Text>
            )}
          </section>
          <section>
            <Typography.Title level={5}>{t('Search engine listing')}</Typography.Title>
            <dl>
              <dt>{t('SEO title')}</dt>
              <dd className="mb-2">{collection.seo.title || collection.name}</dd>
              <dt>{t('SEO description')}</dt>
              <dd className="whitespace-pre-wrap">{collection.seo.description || '—'}</dd>
            </dl>
          </section>
          <CollectionVersionDetails collection={collection} />
        </div>
      )}
    </Drawer>
  )
}
