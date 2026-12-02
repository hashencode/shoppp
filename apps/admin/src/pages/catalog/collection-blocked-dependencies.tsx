import React from 'react'
import { Alert, Button, List } from 'antd'
import { withAppBasePath } from '../../shared/utils/app-base'
import { useI18n } from '../../shared/contexts/i18n-context'

void React

export type CollectionBacklink = {
  fieldPath: string
  href?: string
  placement?: 'header' | 'footer'
  itemLabel?: string
  id: string
  type: string
  version: number
}

export const CollectionBlockedDependencies = ({
  backlinks,
}: {
  backlinks: CollectionBacklink[]
}) => {
  const { t } = useI18n()
  if (!backlinks.length) return null
  return (
    <Alert
      type="warning"
      showIcon
      title={t('Collection is still referenced')}
      description={
        <List
          size="small"
          rowKey={(item) => JSON.stringify([item.id, item.version, item.fieldPath])}
          dataSource={backlinks}
          renderItem={(item) => (
            <List.Item
              actions={
                item.href
                  ? [
                      <Button
                        key="repair"
                        type="link"
                        href={withAppBasePath(
                          item.placement ? item.href : '/storefront/navigation'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        {t('Repair reference')}
                      </Button>,
                    ]
                  : undefined
              }
            >
              {[
                t(
                  item.placement
                    ? item.placement === 'footer'
                      ? 'Footer menu'
                      : 'Header menu'
                    : 'Navigation menus'
                ),
                item.itemLabel,
                t('Version {version}', { version: item.version }),
              ]
                .filter(Boolean)
                .join(' · ')}
            </List.Item>
          )}
        />
      }
    />
  )
}
