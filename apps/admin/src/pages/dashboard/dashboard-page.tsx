import type { ReportingQuery } from '@shoppp/contracts'
import { ArrowDownOutlined, ArrowUpOutlined, InfoCircleOutlined } from '@ant-design/icons'
import {
  Alert,
  Button,
  Col,
  DatePicker,
  Divider,
  Statistic,
  Space,
  Empty,
  Grid,
  Row,
  Skeleton,
  Select,
  Tooltip,
  Typography,
} from 'antd'
import dayjs from 'dayjs'
import React, { useContext, useEffect, useMemo, useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../../infrastructure/auth/use-auth'
import { hasPermission } from '../../infrastructure/auth/permissions'
import { SetupGuideSummaryLink } from '../home/setup-guide-summary-link'
import { AuthContext } from '../../infrastructure/auth/auth-context'
import {
  fetchReportingDefaultCurrency,
  fetchRevenueReport,
  fetchTrafficReport,
  fetchProductSalesReport,
} from '../../services/reporting/api'
import { reportCurrencyOptions } from '../../services/reporting/currencies'
import { useI18n } from '../../shared/contexts/i18n-context'
import { formatMinorCurrency } from '../../shared/i18n/format-currency'
import {
  AnalysisMetricCard,
  AnalysisReportCard,
  AnalysisRank,
} from '../../shared/template-kit/dashboard/analysis-ui'
import { resolveDefaultTimeZone } from '../../shared/utils/time-zones'
import { reportDateRangeClassNames } from '../reports/report-date-range-layout'
import { DashboardChart } from './dashboard-chart'

void React
type DashboardQuery = Omit<ReportingQuery, 'currency'> & { currency?: string }

const todayInZone = (timeZone: string): string => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const part = (name: string) => parts.find((entry) => entry.type === name)!.value
  return `${part('year')}-${part('month')}-${part('day')}`
}

const initialQuery = (storageKey: string | null): DashboardQuery => {
  let timeZone = 'UTC'
  try {
    timeZone = resolveDefaultTimeZone()
  } catch {
    // Keep UTC if the browser cannot resolve its timezone.
  }
  const today = dayjs(todayInZone(timeZone))
  let currency: string | undefined
  try {
    const saved = storageKey ? window.localStorage.getItem(storageKey) : null
    if (reportCurrencyOptions.some((option) => option.value === saved)) currency = saved!
  } catch {
    // Storage may be unavailable; keep the default.
  }
  return {
    ...(currency ? { currency } : {}),
    endDate: today.format('YYYY-MM-DD'),
    startDate: today.subtract(29, 'day').format('YYYY-MM-DD'),
    timeZone,
  }
}

function useReport<Q, R>(query: Q | null, read: (query: Q) => Promise<R>) {
  const [attempt, setAttempt] = useState(0)
  const [snapshot, setSnapshot] = useState<{ query: Q; attempt: number; data: R | null } | null>(
    null
  )
  useEffect(() => {
    if (query === null) return
    let current = true
    void read(query).then(
      (data) => {
        if (current) setSnapshot({ query, attempt, data })
      },
      () => {
        if (current) setSnapshot({ query, attempt, data: null })
      }
    )
    return () => {
      current = false
    }
  }, [query, read, attempt])
  const result =
    snapshot && snapshot.query === query && snapshot.attempt === attempt ? snapshot : null
  return {
    data: result?.data,
    failed: result?.data === null,
    loading: query !== null && !result,
    retry: () => setAttempt((value) => value + 1),
  }
}

const MetricCard = ({
  label,
  description,
  value,
  previous,
  currency,
  series,
  comparisonWindow,
  control,
  empty,
  loading,
  bars = false,
}: {
  label: string
  description: string
  value?: number
  previous?: number
  currency?: string
  series: { date: string; value: number }[]
  comparisonWindow?: string
  control?: React.ReactNode
  empty: boolean
  loading: boolean
  bars?: boolean
}) => {
  const { locale, t } = useI18n()
  const format = (amount: number) =>
    currency
      ? formatMinorCurrency(amount, currency, locale)
      : new Intl.NumberFormat(locale).format(amount)
  const delta = value !== undefined && previous !== undefined ? value - previous : undefined
  const Direction = delta !== undefined && delta < 0 ? ArrowDownOutlined : ArrowUpOutlined
  return (
    <AnalysisMetricCard
      data-metric={label}
      extra={control}
      title={
        <Space size={6}>
          <span>{label}</span>
          <Tooltip title={description} trigger={['hover', 'focus']}>
            <Button
              type="text"
              size="small"
              aria-label={t('About {metric}', { metric: label })}
              icon={<InfoCircleOutlined aria-hidden />}
            />
          </Tooltip>
        </Space>
      }
    >
      {loading ? (
        <Skeleton active paragraph={{ rows: 2 }} title={false} />
      ) : value === undefined ? (
        <Typography.Text type="secondary">{t('Unavailable')}</Typography.Text>
      ) : (
        <div className="flex flex-grow flex-col">
          <div className="flex flex-grow flex-col justify-between">
            <div data-testid="metric-value">
              <Statistic value={value} formatter={() => format(value)} />
            </div>
            {!empty && (
              <DashboardChart
                label={t('Daily trend for {metric}', { metric: label })}
                series={series}
                currency={currency}
                mini
                bars={bars}
              />
            )}
          </div>
          {!empty && delta !== undefined && (
            <>
              <Divider className="!my-3" />
              <Typography.Text
                className="text-[13px]"
                type={delta > 0 ? 'success' : delta < 0 ? 'danger' : 'secondary'}
              >
                <Tooltip title={t('Previous {window}', { window: comparisonWindow ?? '—' })}>
                  <span>
                    {delta !== 0 && (
                      <Direction aria-label={delta > 0 ? t('Increase') : t('Decrease')} />
                    )}{' '}
                    {delta > 0 ? '+' : ''}
                    {format(delta)}
                    {previous! > 0 && (
                      <>
                        {' · '}
                        {new Intl.NumberFormat(locale, {
                          style: 'percent',
                          maximumFractionDigits: 1,
                        }).format(delta / previous!)}
                      </>
                    )}
                  </span>
                </Tooltip>
              </Typography.Text>
            </>
          )}
        </div>
      )}
    </AnalysisMetricCard>
  )
}

export const DashboardPage = () => {
  const { t } = useI18n()
  const { role, permissions, session } = useAuth()
  const location = useLocation()
  if (location.hash === '#setup-guide') return <Navigate to="/welcome" replace />
  const scope = JSON.stringify([
    session?.environment,
    session?.identityId,
    role,
    [...(permissions ?? [])].sort(),
    location.key,
  ])
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{t('Home')}</h1>
      <SetupGuideSummaryLink
        key={scope}
        canRead={hasPermission(role, 'settings.read', permissions)}
      />
      {hasPermission(role, 'reporting.read', permissions) && <DashboardReports />}
    </div>
  )
}

export const DashboardReports = () => {
  const auth = useContext(AuthContext)
  const storageKey = auth?.session
    ? `shoppp.dashboard.currency:${auth.session.environment}:${auth.session.identityId}`
    : null
  return <DashboardContent key={storageKey ?? 'anonymous'} storageKey={storageKey} />
}

const DashboardContent = ({ storageKey }: { storageKey: string | null }) => {
  const navigate = useNavigate()
  const { xl: wideReport } = Grid.useBreakpoint()
  const { locale, t } = useI18n()
  const [query, setQuery] = useState(() => initialQuery(storageKey))
  const [preset, setPreset] = useState('30')
  const [rangeError, setRangeError] = useState(false)
  const [tab, setTab] = useState('sales')
  const { startDate, endDate, timeZone } = query
  const defaults = useReport(query.currency ? null : true, fetchReportingDefaultCurrency)
  const currency = query.currency ?? defaults.data ?? undefined
  const trafficQuery = useMemo(
    () => ({ startDate, endDate, timeZone }),
    [startDate, endDate, timeZone]
  )
  const financialQuery = useMemo(
    () => (currency ? { ...trafficQuery, currency } : null),
    [currency, trafficQuery]
  )
  const sales = useReport(financialQuery, fetchRevenueReport)
  const products = useReport(financialQuery, fetchProductSalesReport)
  const traffic = useReport(trafficQuery, fetchTrafficReport)
  const revenue = sales.data
  const report = traffic.data
  const failures = [
    { label: t('Store currency'), ...defaults },
    { label: t('Sales'), ...sales },
    { label: t('Top products by sales'), ...products },
    { label: t('Page views'), ...traffic },
  ].filter((source) => source.failed)
  const commitDates = (start: string, end: string) => {
    const days = dayjs(end).diff(dayjs(start), 'day')
    if (days < 0 || days > 366) {
      setRangeError(true)
      return
    }
    setRangeError(false)
    setQuery((current) =>
      current.startDate === start && current.endDate === end
        ? current
        : { ...current, startDate: start, endDate: end }
    )
  }
  const changePreset = (value: string) => {
    setPreset(value)
    if (value === 'custom') return
    const today = dayjs(todayInZone(timeZone))
    let start = today
    switch (value) {
      case 'today':
        break
      case 'week':
        start = today.subtract((today.day() + 6) % 7, 'day')
        break
      case 'month':
        start = today.startOf('month')
        break
      case 'year':
        start = today.startOf('year')
        break
      default:
        start = today.subtract(Number(value) - 1, 'day')
    }
    commitDates(start.format('YYYY-MM-DD'), today.format('YYYY-MM-DD'))
  }
  const datePresets = [
    { value: 'today', label: t('Today') },
    { value: '7', label: t('Last 7 days') },
    { value: '30', label: t('Last 30 days') },
    { value: 'week', label: t('This week') },
    { value: 'month', label: t('This month') },
    { value: 'year', label: t('This year') },
    { value: 'custom', label: t('Custom') },
  ]
  const currencyControl = (
    <Select
      aria-label={t('Currency')}
      value={currency}
      options={reportCurrencyOptions}
      placeholder={t('Currency')}
      showSearch
      optionFilterProp="label"
      size="small"
      style={{ minWidth: 88 }}
      onChange={(next: string) => {
        setQuery((current) =>
          current.currency === next ? current : { ...current, currency: next }
        )
        try {
          if (storageKey) window.localStorage.setItem(storageKey, next)
        } catch {
          /* Storage is optional. */
        }
      }}
    />
  )
  const financialWindow = revenue
    ? `${revenue.comparison.startDate}–${revenue.comparison.endDate}`
    : undefined
  const financialMetrics = revenue ? [revenue.current.metrics, revenue.comparison.metrics] : []
  const hasPaidOrders = financialMetrics.some(({ orderCount }) => orderCount > 0)
  const dailyMetrics = revenue?.current.series.map((day) => ({
    ...day,
    averageOrderValue: day.orderCount > 0 ? Math.round(day.grossSales / day.orderCount) : 0,
  }))
  const hasFinancialActivity = financialMetrics.some(
    ({ grossSales, netSales, orderCount, refundTotal }) =>
      grossSales > 0 || netSales !== 0 || orderCount > 0 || refundTotal > 0
  )
  const financialCards = [
    {
      key: 'grossSales' as const,
      label: t('Gross sales'),
      description: t(
        'Order totals counted once when paid orders are created. Later cancellations and refunds do not change this amount.'
      ),
      monetary: true,
      empty: !financialMetrics.some(
        ({ grossSales, orderCount }) => grossSales > 0 || orderCount > 0
      ),
    },
    {
      key: 'orderCount' as const,
      label: t('Paid orders'),
      description: t('Paid orders created in the selected period.'),
      monetary: false,
      empty: !hasPaidOrders,
    },
    {
      key: 'averageOrderValue' as const,
      label: t('Average order value'),
      description: t(
        'Gross sales divided by paid order count, rounded to the currency’s smallest unit. Zero when there are no paid orders.'
      ),
      monetary: true,
      empty: !hasPaidOrders,
    },
  ]
  const renderFinancialCard = (card: (typeof financialCards)[number]) => (
    <Col key={card.key} xs={24} sm={12} xl={6} className="flex">
      <MetricCard
        label={card.label}
        description={card.description}
        value={revenue?.current.metrics[card.key]}
        previous={revenue?.comparison.metrics[card.key]}
        currency={card.monetary ? currency : undefined}
        series={dailyMetrics?.map((row) => ({ date: row.date, value: row[card.key] })) ?? []}
        comparisonWindow={financialWindow}
        control={card.key === 'grossSales' ? currencyControl : undefined}
        empty={card.empty}
        bars={card.key === 'orderCount'}
        loading={defaults.loading || sales.loading}
      />
    </Col>
  )
  const isSales = tab === 'sales'
  const chartLoading = isSales ? defaults.loading || sales.loading : traffic.loading
  const chartData = isSales ? revenue : report
  const rankingReport = isSales ? products.data : report
  const series = isSales
    ? revenue?.current.series.map((row) => ({ date: row.date, value: row.grossSales }))
    : report?.series.map((row) => ({ date: row.date, value: row.pageViews }))
  const rankings = isSales
    ? products.data?.products.map((product) => ({ ...product, value: product.grossSales }))
    : report?.products.map((product) => ({ ...product, value: product.pageViews }))
  const showRanking = !!rankings?.length
  const hasTrafficActivity =
    report &&
    [
      report.uniqueVisitors,
      report.pageViews,
      report.comparison.uniqueVisitors,
      report.comparison.pageViews,
    ].some((value) => value > 0)
  const noActivity =
    revenue &&
    report &&
    products.data &&
    !hasFinancialActivity &&
    !hasTrafficActivity &&
    products.data.products.length === 0 &&
    report.products.length === 0

  const dateControls = (
    <div className="flex max-w-full flex-wrap items-center gap-2">
      <Space size={8} className="hidden lg:inline-flex">
        {datePresets
          .filter(({ value }) => ['today', 'week', 'month', 'year'].includes(value))
          .map(({ value, label }) => (
            <Button
              key={value}
              type={preset === value ? 'link' : 'text'}
              onClick={() => changePreset(value)}
            >
              {label}
            </Button>
          ))}
      </Space>
      <Select
        aria-label={t('Date preset')}
        value={preset}
        onChange={changePreset}
        style={{ minWidth: 130 }}
        options={datePresets}
      />
      <DatePicker.RangePicker
        classNames={reportDateRangeClassNames}
        variant="filled"
        aria-label={t('Date range')}
        value={[dayjs(startDate), dayjs(endDate)]}
        allowClear={false}
        format="YYYY-MM-DD"
        placeholder={[t('Start date'), t('End date')]}
        style={{ maxWidth: '100%' }}
        onChange={(dates) => {
          if (dates?.[0] && dates[1]) {
            setPreset('custom')
            commitDates(dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD'))
          }
        }}
      />
    </div>
  )
  const rangeFeedback = rangeError && (
    <Alert type="warning" title={t('Select an ordered date range of at most 367 days.')} />
  )

  return (
    <div className="space-y-4">
      {failures.length > 0 && (
        <Alert
          type="error"
          showIcon
          title={t('Could not load {reports}.', {
            reports: new Intl.ListFormat(locale).format(failures.map(({ label }) => label)),
          })}
          action={
            <Button size="small" onClick={() => failures.forEach(({ retry }) => retry())}>
              {t('Retry')}
            </Button>
          }
        />
      )}
      <Row gutter={[24, 16]}>
        {renderFinancialCard(financialCards[0]!)}
        <Col xs={24} sm={12} xl={6} className="flex">
          <MetricCard
            label={t('Unique visitors')}
            description={t(
              'Distinct anonymous browsers across the selected period. Daily visitors are deduplicated separately.'
            )}
            value={report?.uniqueVisitors}
            empty={report?.uniqueVisitors === 0 && report.comparison.uniqueVisitors === 0}
            previous={report?.comparison.available ? report.comparison.uniqueVisitors : undefined}
            comparisonWindow={
              report ? `${report.comparison.startDate}–${report.comparison.endDate}` : undefined
            }
            series={
              report?.series.map((row) => ({ date: row.date, value: row.uniqueVisitors })) ?? []
            }
            loading={traffic.loading}
          />
        </Col>
        {financialCards.slice(1).map(renderFinancialCard)}
      </Row>
      <AnalysisReportCard
        tabList={[
          { key: 'sales', tab: t('Sales') },
          { key: 'views', tab: t('Page views') },
        ]}
        activeTabKey={tab}
        onTabChange={setTab}
        tabBarExtraContent={wideReport ? dateControls : undefined}
      >
        {!wideReport && <div className="mb-4">{dateControls}</div>}
        {rangeFeedback}
        <Row gutter={[48, 16]}>
          <Col xs={24} lg={showRanking ? 16 : 24}>
            {chartLoading ? (
              <Skeleton active />
            ) : noActivity ? (
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={t('No sales or visits in this period. Try a different date range.')}
              />
            ) : chartData ? (
              <DashboardChart
                key={showRanking ? 'with-ranking' : 'full-width'}
                label={isSales ? t('Daily gross sales') : t('Daily page views')}
                series={series ?? []}
                currency={isSales ? currency : undefined}
              />
            ) : (
              <Typography.Text type="secondary">{t('Unavailable')}</Typography.Text>
            )}
            {isSales && revenue && financialQuery && (
              <Button
                onClick={() =>
                  navigate(`/reports/orders?${new URLSearchParams(financialQuery).toString()}`)
                }
              >
                {t('View underlying orders')}
              </Button>
            )}
          </Col>
          {showRanking && (
            <Col xs={24} lg={8}>
              <Typography.Title level={5}>
                {isSales ? t('Top products by sales') : t('Top products by page views')}
              </Typography.Title>
              <ol className="mt-2.5 list-none p-0">
                {rankings!.map((product, index) => (
                  <li key={product.productId} className="mt-4 flex items-center gap-2">
                    <AnalysisRank rank={index + 1} />
                    <span className="min-w-0 flex-1 break-words">
                      {product.path && rankingReport?.storefrontOrigin ? (
                        <a
                          href={`${rankingReport.storefrontOrigin}${product.path}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          {product.name}
                        </a>
                      ) : (
                        product.name
                      )}
                    </span>
                    <span className="shrink-0">
                      {isSales && currency
                        ? formatMinorCurrency(product.value, currency, locale)
                        : new Intl.NumberFormat(locale).format(product.value)}
                    </span>
                  </li>
                ))}
              </ol>
            </Col>
          )}
        </Row>
      </AnalysisReportCard>
    </div>
  )
}
