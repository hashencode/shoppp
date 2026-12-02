import type { AdminOrderDetail } from '@shoppp/contracts'
import { Card, Descriptions, Divider, Table, Tag } from 'antd'
import dayjs from 'dayjs'
import React from 'react'

import { useI18n } from '../../shared/contexts/i18n-context'
import { formatMinorCurrency } from '../../shared/i18n/format-currency'
import {
  hasShipmentDetails,
  orderStatusLabel,
  timelineKind,
  timelineLabel,
  timelineStatus,
} from './order-timeline-messages'

void React

export const OrderFacts = ({ detail }: { detail: AdminOrderDetail }) => {
  const { locale, t } = useI18n()
  const { facts, timeline } = detail
  const { shippingAddress: address, totals } = facts
  const money = (amount: number) => formatMinorCurrency(amount, facts.currency, locale)

  return (
    <Card variant="borderless">
      <Descriptions title={t('Order summary')} column={{ xs: 1, sm: 2, lg: 3 }}>
        <Descriptions.Item label={t('Payment status')}>
          <Tag color={facts.paymentStatus === 'paid' ? 'success' : 'default'}>
            {orderStatusLabel(facts.paymentStatus, t)}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label={t('Order state')}>
          <Tag>{orderStatusLabel(facts.orderStatus, t)}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label={t('Fulfillment status')}>
          <Tag color={facts.fulfillmentStatus === 'shipped' ? 'cyan' : 'default'}>
            {orderStatusLabel(facts.fulfillmentStatus, t)}
          </Tag>
        </Descriptions.Item>
        <Descriptions.Item label={t('Created')}>
          {dayjs(facts.createdAt).format('YYYY-MM-DD HH:mm')}
        </Descriptions.Item>
        <Descriptions.Item label={t('Currency')}>{facts.currency}</Descriptions.Item>
        <Descriptions.Item label={t('Total')}>{money(totals.grandTotal)}</Descriptions.Item>
      </Descriptions>
      <Divider />
      <Descriptions title={t('Shipping details')} column={{ xs: 1, sm: 2, lg: 3 }}>
        <Descriptions.Item label={t('Recipient')}>{address.name}</Descriptions.Item>
        <Descriptions.Item label={t('Customer email')}>{facts.email}</Descriptions.Item>
        {address.phone && <Descriptions.Item label={t('Phone')}>{address.phone}</Descriptions.Item>}
        <Descriptions.Item label={t('Shipping address')} span="filled">
          {[
            address.line1,
            address.line2,
            address.city,
            address.region,
            address.postalCode,
            address.countryCode,
          ]
            .filter(Boolean)
            .join(', ')}
        </Descriptions.Item>
      </Descriptions>
      <Divider />
      <h2 className="mb-3.5 text-base font-medium">{t('Order items')}</h2>
      <Table
        rowKey="sku"
        pagination={false}
        dataSource={facts.lines}
        scroll={{ x: 840 }}
        columns={[
          { key: 'product', title: t('Product'), dataIndex: 'productName' },
          { key: 'variant', title: t('Variant'), dataIndex: 'variantName', width: 150 },
          { key: 'sku', title: 'SKU', dataIndex: 'sku', width: 206 },
          {
            key: 'price',
            title: t('Unit price'),
            width: 115,
            align: 'right',
            render: (_, line) => formatMinorCurrency(line.unitPriceAmount, line.currency, locale),
          },
          {
            key: 'quantity',
            title: t('Quantity'),
            dataIndex: 'quantity',
            align: 'right',
            width: 86,
          },
          {
            key: 'total',
            title: t('Line total'),
            width: 120,
            align: 'right',
            render: (_, line) => formatMinorCurrency(line.lineTotalAmount, line.currency, locale),
          },
        ]}
      />
      <Descriptions className="mt-4" size="small" column={{ xs: 1, sm: 2, lg: 3 }}>
        <Descriptions.Item label={t('Subtotal')}>{money(totals.subtotal)}</Descriptions.Item>
        <Descriptions.Item label={t('Discount')}>
          {money(-totals.discountTotal || 0)}
        </Descriptions.Item>
        <Descriptions.Item label={t('Shipping fee')}>
          {money(totals.shippingTotal)}
        </Descriptions.Item>
        <Descriptions.Item label={t('Tax')}>{money(totals.taxTotal)}</Descriptions.Item>
        <Descriptions.Item label={t('Total')}>
          <strong>{money(totals.grandTotal)}</strong>
        </Descriptions.Item>
      </Descriptions>
      <Divider />
      <h2 className="mb-3.5 text-base font-medium">{t('Order activity')}</h2>
      <Table
        rowKey="id"
        pagination={false}
        dataSource={timeline}
        locale={{ emptyText: t('No operational events recorded.') }}
        scroll={{ x: 740 }}
        columns={[
          {
            key: 'created',
            title: t('Time'),
            width: 158,
            dataIndex: 'createdAt',
            render: (value: string) => dayjs(value).format('YYYY-MM-DD HH:mm'),
          },
          {
            key: 'kind',
            title: t('Type'),
            width: 120,
            dataIndex: 'kind',
            render: (kind: string) => timelineKind(kind, t),
          },
          {
            key: 'event',
            title: t('Event'),
            render: (_, entry) => {
              const label = timelineLabel(entry, t)
              const status = timelineStatus(entry, t)
              return (
                <div className="whitespace-pre-wrap break-words">
                  <div>{label}</div>
                  {entry.status && status !== label && (
                    <div className="text-[color:var(--ant-color-text-secondary)]">{status}</div>
                  )}
                  {entry.amount !== undefined && <div>{money(entry.amount)}</div>}
                  {entry.status === 'shipped' && hasShipmentDetails(entry) && (
                    <dl className="m-0 text-sm">
                      <div>
                        <dt className="inline">{t('Carrier')} · </dt>
                        <dd className="inline">{entry.carrier ?? '—'}</dd>
                      </div>
                      <div>
                        <dt className="inline">{t('Tracking number')} · </dt>
                        <dd className="inline">{entry.trackingNumber ?? '—'}</dd>
                      </div>
                    </dl>
                  )}
                </div>
              )
            },
          },
          {
            key: 'actor',
            title: t('Actor'),
            width: 150,
            dataIndex: 'actor',
            render: (actor: string | null) => actor ?? '—',
          },
          {
            key: 'reason',
            title: t('Reason'),
            dataIndex: 'reason',
            render: (reason: string | null) => (
              <span className="whitespace-pre-wrap break-words">{reason ?? '—'}</span>
            ),
          },
        ]}
      />
    </Card>
  )
}
