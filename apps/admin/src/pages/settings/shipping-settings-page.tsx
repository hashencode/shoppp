import type { ShippingMethodConfiguration, ShippingZoneConfiguration } from '@shoppp/contracts'
import {
  Button,
  Divider,
  Form,
  Input,
  InputNumber,
  Select,
  Space,
  Table,
  Tag,
  Typography,
} from 'antd'
import React, { useRef, useState } from 'react'

import { hasPermission } from '../../infrastructure/auth/permissions'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { useLocalizedApiError } from '../../shared/i18n/api-error'
import { fetchShippingZones, saveShippingZone } from '../../services/shipping/api'
import { useI18n } from '../../shared/contexts/i18n-context'
import { StandardListPageRecipe } from '../../shared/template-kit/recipes/standard-list-page-recipe'
import { ListRowActions } from '../../shared/components/list-row-actions'
import { formatMinorCurrency } from '../../shared/i18n/format-currency'
import { ForbiddenPage } from '../forbidden-page'

import { CrudFormDrawerRecipe } from '../../shared/template-kit/recipes/crud-form-drawer-recipe'
import { normalizeApiError } from '../../infrastructure/http/api-client'
void React

type EditableMethod = Omit<ShippingMethodConfiguration, 'id'> & { id?: string }
type ShippingFormValues = {
  countries: string[]
  id?: string
  methods: EditableMethod[]
  name: string
  reason: string
  status: 'active' | 'disabled'
}

const emptyMethod = (): EditableMethod => ({
  calculationType: 'flat',
  currency: 'USD',
  freeThresholdAmount: null,
  maxWeightGrams: null,
  minWeightGrams: null,
  name: '',
  priceAmount: 0,
  status: 'active',
})

type ZoneFilter = { name?: string; status?: string }
const initialFilters: ZoneFilter = {}
const requestZones = async ({ name, status }: ZoneFilter) => {
  const zones = await fetchShippingZones()
  const query = name?.trim().toLowerCase()
  return zones.filter(
    (zone) =>
      (!status || zone.status === status) && (!query || zone.name.toLowerCase().includes(query))
  )
}
const selectZones = (zones: ShippingZoneConfiguration[] | null) => zones ?? []

const toRequest = (values: ShippingFormValues) => ({
  confirm: true as const,
  reason: values.reason ?? '',
  zone: {
    countries: (values.countries ?? []).map((country) => country.toUpperCase()),
    ...(values.id ? { id: values.id } : {}),
    methods: (values.methods ?? []).map((method) => ({
      ...method,
      currency: method.currency.toUpperCase(),
      freeThresholdAmount: method.freeThresholdAmount ?? null,
      maxWeightGrams: method.maxWeightGrams ?? null,
      minWeightGrams: method.minWeightGrams ?? null,
    })),
    name: values.name ?? '',
    status: values.status,
  },
})

export const ShippingSettingsPage = () => {
  const { role, permissions } = useAuth()
  const { t, locale } = useI18n()
  const localizeError = useLocalizedApiError()
  const canRead = hasPermission(role, 'settings.read', permissions)
  const canWrite = hasPermission(role, 'settings.write', permissions)
  const [editor, setEditor] = useState<{
    values: ShippingFormValues
    reload: () => Promise<void>
  } | null>(null)
  const pendingSaveRef = useRef<{ fingerprint: string; key: string } | null>(null)
  const [form] = Form.useForm<ShippingFormValues>()
  const openEditor = (reload: () => Promise<void>, zone?: ShippingZoneConfiguration) => {
    if (!canWrite || editor) return
    pendingSaveRef.current = null
    const values: ShippingFormValues = zone
      ? {
          countries: zone.countries,
          id: zone.id,
          methods: zone.methods.map((method) => ({ ...method })),
          name: zone.name,
          reason: '',
          status: zone.status,
        }
      : {
          countries: [],
          id: undefined,
          methods: [emptyMethod()],
          name: '',
          reason: '',
          status: 'active',
        }
    form.resetFields()
    form.setFieldsValue(values)
    setEditor({ values, reload })
  }

  if (!canRead) return <ForbiddenPage />

  return (
    <>
      <StandardListPageRecipe<
        ZoneFilter,
        ZoneFilter,
        ShippingZoneConfiguration[],
        ShippingZoneConfiguration
      >
        spec={{
          pageTitle: t('Shipping'),
          cardTitle: t('Shipping zones'),
          tableId: 'shipping-zones-list',
          paginationMode: 'local',
          initialFilters,
          toFilters: (values) => values,
          request: requestZones,
          selectItems: selectZones,
          mapError: (error) => ({
            get message() {
              return localizeError(error)
            },
          }),
          filterFields: [
            {
              name: 'name',
              label: t('Zone name'),
              type: 'input',
              inputProps: { allowClear: true },
            },
            {
              name: 'status',
              label: t('Status'),
              type: 'select',
              selectProps: { allowClear: true },
              options: ['active', 'disabled'].map((value) => ({ label: t(value), value })),
            },
          ],
          toolbarExtraVisible: canWrite,
          toolbarExtra: ({ reload }) =>
            canWrite && (
              <Button type="primary" disabled={Boolean(editor)} onClick={() => openEditor(reload)}>
                {t('New zone')}
              </Button>
            ),
          stateCopy: {
            loadingTitle: t('Loading shipping zones'),
            errorTitle: t('List could not be loaded'),
            partialTitle: t('Refresh failed. Showing previously loaded data.'),
            emptyDescription: t('No matching shipping zones.'),
          },
          buildColumns: ({ reload, resolveActionColumnWidth }) => [
            { key: 'name', title: t('Zone'), dataIndex: 'name', width: 180 },
            {
              key: 'status',
              title: t('Status'),
              dataIndex: 'status',
              width: 100,
              render: (status: ShippingZoneConfiguration['status']) => (
                <Tag color={status === 'active' ? 'success' : 'default'}>{t(status)}</Tag>
              ),
            },
            {
              key: 'countries',
              title: t('Countries'),
              width: 210,
              render: (_, zone) => (
                <Space size={[4, 4]} wrap>
                  {zone.countries.map((country) => (
                    <Tag key={country}>{country}</Tag>
                  ))}
                </Space>
              ),
            },
            {
              key: 'methods',
              title: t('Methods'),
              render: (_, zone) => (
                <Space orientation="vertical" size={2}>
                  {zone.methods.map((method) => (
                    <span key={method.id}>
                      {method.name} ·{' '}
                      {t(method.calculationType === 'weight' ? 'Weight-based rate' : 'Flat rate')} ·{' '}
                      {formatMinorCurrency(method.priceAmount, method.currency, locale)}
                      {method.status === 'disabled' ? ` · ${t('disabled')}` : ''}
                    </span>
                  ))}
                </Space>
              ),
            },
            ...(canWrite
              ? [
                  {
                    key: 'actions',
                    title: t('Actions'),
                    width: resolveActionColumnWidth(64),
                    render: (_: unknown, zone: ShippingZoneConfiguration) => (
                      <ListRowActions
                        actions={[
                          {
                            key: 'edit',
                            label: t('Edit'),
                            disabled: Boolean(editor),
                            onClick: () => openEditor(reload, zone),
                          },
                        ]}
                      />
                    ),
                  },
                ]
              : []),
          ],
          buildTableNode: ({
            columns,
            dataSource,
            loading,
            pagination,
            tableSize,
            tableClassName,
          }) => (
            <Table<ShippingZoneConfiguration>
              rowKey="id"
              columns={columns}
              dataSource={dataSource}
              loading={loading}
              pagination={pagination}
              size={tableSize}
              className={tableClassName}
              scroll={{ x: 800 }}
            />
          ),
        }}
      />
      {editor ? (
        <CrudFormDrawerRecipe<ShippingFormValues>
          spec={{
            title: t(editor.values.id ? 'Edit shipping zone' : 'New shipping zone'),
            successTitle: t('Shipping zone saved.'),
            parsedMode: {
              ok: true,
              mode: editor.values.id ? 'modify' : 'add',
              resourceKey: editor.values.id,
            },
            permissionDenied: !canWrite,
            detailLoading: false,
            detailError: null,
            saveLoading: false,
            isReadonly: !canWrite,
            form,
            initialValues: editor.values,
            onRetryDetail: () => undefined,
            onResetAll: () => {
              form.resetFields()
              form.setFieldsValue(editor.values)
            },
            hasUnsavedChanges: () =>
              JSON.stringify(toRequest(form.getFieldsValue(true))) !==
              JSON.stringify(toRequest(editor.values)),
            onClose: () => {
              pendingSaveRef.current = null
              setEditor(null)
            },
            onSaved: editor.reload,
            onSubmit: async (values) => {
              if (!canWrite)
                return {
                  success: false,
                  error: normalizeApiError(new Error('Shipping settings are read-only.')),
                }
              const request = toRequest(values)
              const fingerprint = JSON.stringify(request)
              if (pendingSaveRef.current?.fingerprint !== fingerprint) {
                pendingSaveRef.current = {
                  fingerprint,
                  key: `shipping-zone-${request.zone.id ?? 'create'}-${crypto.randomUUID()}`,
                }
              }
              try {
                await saveShippingZone(request, pendingSaveRef.current.key)
                pendingSaveRef.current = null
                return { success: true }
              } catch (error) {
                return { success: false, error: normalizeApiError(error) }
              }
            },
            renderFields: () => (
              <>
                <Form.Item name="id" hidden>
                  <Input />
                </Form.Item>
                <Form.Item name="name" label={t('Zone name')} rules={[{ required: true }]}>
                  <Input />
                </Form.Item>
                <Form.Item name="status" label={t('Status')} rules={[{ required: true }]}>
                  <Select
                    className="w-full"
                    options={['active', 'disabled'].map((value) => ({ label: t(value), value }))}
                  />
                </Form.Item>
                <Form.Item
                  name="countries"
                  label={t('Countries or regions')}
                  rules={[
                    { required: true, message: t('Add at least one two-letter country code.') },
                  ]}
                >
                  <Select mode="tags" tokenSeparators={[',']} />
                </Form.Item>
                <Form.List name="methods">
                  {(fields, { add, remove }) => (
                    <Space orientation="vertical" className="w-full">
                      {fields.map((field, index) => (
                        <section key={field.key} className="min-w-0">
                          <Divider />
                          <Form.Item name={[field.name, 'id']} hidden>
                            <Input />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'name']}
                            label={t('Method {number}', { number: index + 1 })}
                            rules={[{ required: true }]}
                          >
                            <Input />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'calculationType']}
                            label={t('Calculation')}
                            rules={[{ required: true }]}
                          >
                            <Select
                              options={['flat', 'weight'].map((value) => ({
                                label: t(value === 'flat' ? 'Flat rate' : 'Weight-based rate'),
                                value,
                              }))}
                            />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'priceAmount']}
                            label={t('Price (minor units)')}
                            rules={[{ required: true }]}
                          >
                            <InputNumber min={0} precision={0} className="w-full" />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'currency']}
                            label={t('Currency')}
                            rules={[{ required: true, len: 3 }]}
                          >
                            <Input maxLength={3} />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'freeThresholdAmount']}
                            label={t('Free threshold')}
                          >
                            <InputNumber min={0} precision={0} className="w-full" />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'minWeightGrams']}
                            label={t('Minimum grams')}
                          >
                            <InputNumber min={0} precision={0} className="w-full" />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'maxWeightGrams']}
                            label={t('Maximum grams')}
                          >
                            <InputNumber min={0} precision={0} className="w-full" />
                          </Form.Item>
                          <Form.Item
                            name={[field.name, 'status']}
                            label={t('Status')}
                            rules={[{ required: true }]}
                          >
                            <Select
                              options={['active', 'disabled'].map((value) => ({
                                label: t(value),
                                value,
                              }))}
                            />
                          </Form.Item>
                          {fields.length > 1 ? (
                            <Button danger onClick={() => remove(field.name)}>
                              {t('Remove method')}
                            </Button>
                          ) : null}
                        </section>
                      ))}
                      <Button onClick={() => add(emptyMethod())}>{t('Add shipping method')}</Button>
                    </Space>
                  )}
                </Form.List>
                <Form.Item
                  name="reason"
                  label={t('Change reason')}
                  className="mt-4"
                  rules={[{ required: true, min: 3, max: 500 }]}
                >
                  <Input.TextArea rows={3} maxLength={500} />
                </Form.Item>
                <Typography.Paragraph type="secondary" className="mb-0">
                  {t('New checkouts will use these shipping options and rates.')}
                </Typography.Paragraph>
              </>
            ),
          }}
        />
      ) : null}
    </>
  )
}
