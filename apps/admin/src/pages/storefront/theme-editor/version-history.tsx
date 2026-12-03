import React, { useState } from 'react'
import { Alert, Button, Drawer, Empty, Form, Input, List, Modal, Space, Tag } from 'antd'
import type { StorefrontPublication } from '@shoppp/contracts'
import { rollbackStorefrontPublication } from '../../../services/storefront/api'
import { useI18n } from '../../../shared/contexts/i18n-context'
import {
  localizeThemeError,
  publicationFailureMessages,
  publicationStatusMessages,
  themeErrorCode,
} from '../theme-feedback'
import type { PublicationStatus } from './use-publication-status'

void React
export function VersionHistory({
  open,
  onClose,
  status,
  canRestore,
  onSubmitted,
}: {
  open: boolean
  onClose: () => void
  status: PublicationStatus
  canRestore: boolean
  onSubmitted: (item: StorefrontPublication) => void
}) {
  const { t, locale } = useI18n()
  const [target, setTarget] = useState<{ item: StorefrontPublication; activeId: string } | null>(
    null
  )
  const [reason, setReason] = useState('')
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<unknown>(null)
  const active = status.verified ? status.context?.active.publication : null
  const records = status.context?.publications ?? []
  const canSubmit =
    !!target && canRestore && !status.error && !status.pending && active?.id === target.activeId
  async function restore() {
    if (!target || !canSubmit || !reason.trim() || working) return
    setWorking(true)
    setError(null)
    try {
      const result = await rollbackStorefrontPublication({
        targetPublicationId: target.item.id,
        expectedActivePublicationId: target.activeId,
        reason: reason.trim(),
      })
      setTarget(null)
      onSubmitted(result)
      await status.refresh()
    } catch (cause) {
      setError(cause)
      await status.refresh()
    } finally {
      setWorking(false)
    }
  }
  const errorDetail = (cause: unknown) => {
    const key = publicationFailureMessages[themeErrorCode(cause) ?? '']
    return key ? t(key) : localizeThemeError(cause, t)
  }
  return (
    <>
      <Drawer
        title={t('Version history')}
        open={open}
        size={720}
        onClose={onClose}
        extra={<Button onClick={() => void status.refresh()}>{t('Refresh status')}</Button>}
      >
        {status.error ? <Alert type="error" title={errorDetail(status.error)} /> : null}
        {status.context && !['none', 'verified'].includes(status.context.active.verification) && (
          <Alert type="warning" title={t('Online version could not be verified.')} />
        )}
        <List
          loading={!status.context && !status.error}
          dataSource={records}
          locale={{
            emptyText: (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t('No publication history yet')}
              />
            ),
          }}
          renderItem={(item) => {
            const retryRollback =
              item.operation === 'rollback' &&
              item.status === 'failed' &&
              item.id === records[0]?.id
            const previous = retryRollback
              ? records.find((row) => row.id === item.rollbackOf)
              : item
            return (
              <List.Item
                actions={
                  canRestore &&
                  previous?.status === 'succeeded' &&
                  previous.receipt &&
                  previous.environment === status.context?.environment &&
                  previous.id !== active?.id
                    ? [
                        <Button
                          key="restore"
                          disabled={!active || !!status.pending || !!status.error}
                          onClick={() => {
                            if (active) {
                              setTarget({ item: previous, activeId: active.id })
                              setReason(retryRollback ? item.reason : '')
                              setError(null)
                            }
                          }}
                        >
                          {t(retryRollback ? 'Retry rollback' : 'Restore this version')}
                        </Button>,
                      ]
                    : []
                }
              >
                <List.Item.Meta
                  title={
                    <Space>
                      <span>{new Date(item.createdAt).toLocaleString(locale)}</span>
                      <Tag color={item.id === active?.id ? 'green' : undefined}>
                        {t(
                          item.id === active?.id
                            ? 'Currently online'
                            : publicationStatusMessages[item.status]
                        )}
                      </Tag>
                      {item.operation === 'rollback' && <span>{t('Rollback')}</span>}
                    </Space>
                  }
                  description={
                    <>
                      {item.reason}
                      {item.status === 'failed' && (
                        <div>
                          {t(
                            publicationFailureMessages[item.failureCode ?? ''] ??
                              'Publication did not complete. Refresh its status before retrying.'
                          )}
                        </div>
                      )}
                    </>
                  }
                />
              </List.Item>
            )
          }}
        />
      </Drawer>
      <Modal
        title={t('Restore previous storefront version?')}
        open={!!target && open}
        okText={t('Confirm rollback')}
        okButtonProps={{ disabled: !canSubmit || !reason.trim() }}
        confirmLoading={working}
        onOk={() => void restore()}
        onCancel={() => {
          if (!working) setTarget(null)
        }}
        destroyOnHidden
      >
        <p>
          {t('Restore the storefront version from {date}? Current transactions remain in place.', {
            date: target ? new Date(target.item.createdAt).toLocaleString(locale) : '',
          })}
        </p>
        {error ? <Alert type="error" title={errorDetail(error)} /> : null}
        {target && !canSubmit && (
          <Alert
            type="warning"
            title={t('The online version changed. Refresh and review it before continuing.')}
          />
        )}
        <Form layout="vertical">
          <Form.Item label={t('Reason')} htmlFor="restore-version-reason" required>
            <Input.TextArea
              id="restore-version-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
              disabled={working}
            />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}
