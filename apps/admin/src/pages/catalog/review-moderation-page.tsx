import { Alert, Button, Form, Input, Modal, Space, Table, Typography } from 'antd'
import dayjs from 'dayjs'
import React, { useCallback, useId, useRef, useState } from 'react'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { normalizeApiError, type ApiError } from '../../infrastructure/http/api-client'
import {
  fetchPendingProductReviews,
  fetchProductReview,
  moderateProductReview,
  type ProductReview,
} from '../../services/catalog/api'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { useI18n } from '../../shared/contexts/i18n-context'
import { useFormDialog } from '../../shared/hooks/use-form-dialog'
import { localizeApiError } from '../../shared/i18n/api-error'
import { StandardListPageRecipe, type StandardListPageSpec } from '../../shared/template-kit/list'

void React

type ReviewPage = Awaited<ReturnType<typeof fetchPendingProductReviews>>
type Decision = 'approved' | 'rejected'

const decisionNotice = {
  approved: 'Review approved. It will appear in the store after the next catalog update goes live.',
  rejected: 'Review rejected.',
} as const

export function ReviewModerationPage() {
  const { t } = useI18n()
  const { role, permissions } = useAuth()
  const canModerate = hasPermission(role, 'reviews.moderate', permissions)
  const [displayed, setDisplayed] = useState<ReviewPage | null>(null)
  const inFlight = useRef<Promise<ReviewPage> | null>(null)
  const appendTo = useRef<ReviewPage | null>(null)
  const [reading, setReading] = useState(false)
  const completed = useRef(new Set<string>())
  const [selected, setSelected] = useState<ProductReview | null>(null)
  const [opening, setOpening] = useState(false)
  const [reason, setReason] = useState('')
  const reasonId = useId()
  const [actionError, setActionError] = useState<ApiError | null>(null)
  const [listError, setListError] = useState<ApiError | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const dialog = useFormDialog({
    open: selected !== null,
    onClose: () => {
      setSelected(null)
      setReason('')
      setActionError(null)
    },
    getSubmission: () => reason.trim(),
  })

  const selectItems = useCallback(
    (page: ReviewPage | null) => page?.items.filter((row) => !completed.current.has(row.id)) ?? [],
    []
  )

  const request = () => {
    if (inFlight.current) return inFlight.current
    const previous = appendTo.current
    appendTo.current = null
    setReading(true)
    inFlight.current = fetchPendingProductReviews(previous?.nextCursor ?? undefined)
      .then((next) => {
        if (!previous) return next
        const items = new Map(selectItems(previous).map((row) => [row.id, row]))
        for (const row of next.items) items.set(row.id, row)
        return { items: [...items.values()], nextCursor: next.nextCursor }
      })
      .finally(() => {
        inFlight.current = null
        setReading(false)
      })
    return inFlight.current
  }

  const removeFromQueue = (id: string, message: string) => {
    completed.current.add(id)
    setNotice(message)
  }

  const openReview = async (id: string) => {
    if (opening || selected || !canModerate) return
    setOpening(true)
    setActionError(null)
    setNotice(null)
    try {
      const review = await fetchProductReview(id)
      if (review.status === 'pending') {
        setSelected(review)
      } else {
        removeFromQueue(id, 'This review has already been moderated.')
      }
    } catch (cause) {
      setActionError(normalizeApiError(cause))
    } finally {
      setOpening(false)
    }
  }

  const decide = async (decision: Decision) => {
    if (!selected || !canModerate || reason.trim().length < 3) return
    setActionError(null)
    try {
      await moderateProductReview(selected.id, decision, reason.trim())
      if (!dialog.isCurrent()) return
      dialog.complete()
      removeFromQueue(selected.id, decisionNotice[decision])
    } catch (cause) {
      if (!dialog.isCurrent()) return
      const error = normalizeApiError(cause)
      if (error.code === 'review_already_moderated') {
        dialog.complete()
        removeFromQueue(selected.id, 'This review has already been moderated.')
      } else {
        setActionError(error)
      }
    }
  }

  const spec: StandardListPageSpec<
    Record<string, never>,
    object,
    ReviewPage,
    ProductReview,
    { error: ApiError }
  > = {
    pageTitle: t('Reviews'),
    cardTitle: t('Pending reviews'),
    tableId: 'catalog-reviews',
    initialFilters: {},
    toFilters: () => ({}),
    filterFields: [],
    request,
    selectItems,
    transformResponse: (page) => {
      setDisplayed(page)
      const ids = new Set(page.items.map((row) => row.id))
      for (const id of completed.current) if (!ids.has(id)) completed.current.delete(id)
      return page
    },
    mapError: (cause) => ({ error: normalizeApiError(cause) }),
    onError: ({ error }) => setListError(error),
    stateCopy: {
      loadingTitle: t('Loading reviews'),
      emptyDescription: t(
        displayed?.nextCursor
          ? 'All loaded reviews have been moderated.'
          : 'No reviews are awaiting moderation.'
      ),
      emptyActionLabel: displayed?.nextCursor ? '' : t('Reload'),
      errorTitle: t('List could not be loaded'),
      errorDescription: listError ? localizeApiError(listError, t) : undefined,
      partialTitle: t('Refresh failed. Showing previously loaded data.'),
      partialDescription: listError ? localizeApiError(listError, t) : undefined,
    },
    renderBeforeFilter:
      actionError && !selected ? (
        <Alert showIcon type="error" title={localizeApiError(actionError, t)} />
      ) : notice ? (
        <Alert showIcon type="info" title={t(notice)} />
      ) : undefined,
    toolbarExtraVisible: !!displayed?.nextCursor,
    toolbarExtra: displayed?.nextCursor
      ? ({ reload }) => (
          <Button
            disabled={reading || opening || !!selected}
            onClick={() => {
              if (inFlight.current) return
              appendTo.current = displayed
              void reload()
            }}
          >
            {t('Load more reviews')}
          </Button>
        )
      : null,
    buildColumns: ({ resolveActionColumnLayout }) => {
      const layout = resolveActionColumnLayout([[75]])
      return [
        {
          key: 'product',
          dataIndex: 'productName',
          title: t('Product'),
          width: 190,
          ellipsis: true,
          render: (name: string) => name || '—',
        },
        {
          key: 'customer',
          dataIndex: 'displayName',
          title: t('Shopper'),
          width: 140,
          ellipsis: true,
        },
        {
          key: 'rating',
          dataIndex: 'rating',
          title: t('Rating'),
          width: 80,
          render: (rating: number) => `${rating}/5`,
        },
        { key: 'body', dataIndex: 'body', title: t('Review text'), ellipsis: true },
        {
          key: 'submitted',
          dataIndex: 'submittedAt',
          title: t('Submitted at'),
          width: 160,
          render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
        },
        {
          key: 'actions',
          title: t('Actions'),
          width: layout.columnWidth,
          render: (_, row) => (
            <ListRowActions
              layoutMode={layout.mode}
              maxRowContentWidth={layout.maxRowContentWidth}
              actions={[
                {
                  key: 'review',
                  label: t('Moderate'),
                  contentWidth: 75,
                  disabled: opening || !!selected,
                  onClick: () => openReview(row.id),
                },
              ]}
            />
          ),
        },
      ]
    },
    buildTableNode: ({ columns, dataSource, loading, tableClassName, tableSize }) => (
      <Table<ProductReview>
        rowKey="id"
        columns={columns}
        dataSource={dataSource}
        className={tableClassName}
        size={tableSize}
        scroll={{ x: 900 }}
        loading={loading}
        pagination={false}
      />
    ),
  }

  if (!canModerate) return <Alert type="error" title={t('Access denied')} />
  const decisionDisabled = reason.trim().length < 3 || dialog.busy
  return (
    <>
      <StandardListPageRecipe spec={spec} />
      <Modal
        title={t('Moderate review')}
        open={!!selected}
        onCancel={dialog.requestClose}
        mask={{ closable: !dialog.busy }}
        keyboard={!dialog.busy}
        footer={
          <Space>
            <Button
              danger
              disabled={decisionDisabled}
              onClick={() => void dialog.submit(() => decide('rejected'))}
            >
              {t('Reject')}
            </Button>
            <Button
              type="primary"
              disabled={decisionDisabled}
              onClick={() => void dialog.submit(() => decide('approved'))}
            >
              {t('Approve')}
            </Button>
          </Space>
        }
      >
        {selected && (
          <>
            <Typography.Text strong>{selected.productName || '—'}</Typography.Text>
            <Typography.Paragraph type="secondary">
              {selected.displayName} · {selected.rating}/5
            </Typography.Paragraph>
            <Typography.Paragraph className="whitespace-pre-wrap break-words">
              {selected.body}
            </Typography.Paragraph>
            <Form.Item label={t('Decision reason')} required htmlFor={reasonId} layout="vertical">
              <Input.TextArea
                id={reasonId}
                disabled={dialog.busy}
                maxLength={500}
                placeholder={t('Enter 3–500 characters')}
                rows={3}
                value={reason}
                onChange={(event) => setReason(event.target.value)}
              />
            </Form.Item>
            <Typography.Paragraph type="secondary">
              {t('Approved reviews appear in the store after the next catalog update goes live.')}
            </Typography.Paragraph>
            {actionError && (
              <Alert showIcon type="error" title={localizeApiError(actionError, t)} />
            )}
          </>
        )}
      </Modal>
    </>
  )
}
