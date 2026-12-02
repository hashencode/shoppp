import {
  currencyCodeSchema,
  trafficReportSchema,
  productSalesReportSchema,
} from '@shoppp/contracts'
import type {
  TrafficQuery,
  TrafficReport,
  ProductSalesReport,
  ReportExport,
  ReportExportRequest,
  ReportOrderRow,
  ReportingQuery,
  RevenueReport,
} from '@shoppp/contracts'
import { apiClient } from '../../infrastructure/http/api-client'

export type ReportOrderFilters = ReportingQuery & {
  page?: number
  pageSize?: number
  query?: string
}

export const fetchReportingDefaultCurrency = async (): Promise<string> => {
  const response = await apiClient.get<{ data: { defaultCurrency: string } }>(
    '/admin/reporting/defaults'
  )
  return currencyCodeSchema.parse(response.data.data.defaultCurrency)
}

export const fetchRevenueReport = async (query: ReportingQuery): Promise<RevenueReport> => {
  const response = await apiClient.get<{ data: RevenueReport }>('/admin/reporting/revenue', {
    params: query,
  })
  return response.data.data
}

export const fetchReportOrders = async (
  filters: ReportOrderFilters
): Promise<{ data: ReportOrderRow[]; page: number; pageSize: number; total: number }> => {
  const response = await apiClient.get<{
    data: ReportOrderRow[]
    meta: { page: number; pageSize: number; total: number }
  }>('/admin/reporting/orders', { params: filters })
  return { data: response.data.data, ...response.data.meta }
}

export const createReportExport = async (
  input: ReportExportRequest,
  idempotencyKey: string
): Promise<ReportExport> => {
  const response = await apiClient.post<{ data: ReportExport }>('/admin/reporting/exports', input, {
    headers: {
      'Idempotency-Key': idempotencyKey,
    },
  })
  return response.data.data
}

export const fetchReportExport = async (id: string): Promise<ReportExport> => {
  const response = await apiClient.get<{ data: ReportExport }>(
    `/admin/reporting/exports/${encodeURIComponent(id)}`
  )
  return response.data.data
}

export const reportExportDownloadUrl = (id: string): string =>
  apiClient.getUri({ url: `/admin/reporting/exports/${encodeURIComponent(id)}/download` })

export const fetchTrafficReport = async (query: TrafficQuery): Promise<TrafficReport> => {
  const response = await apiClient.get<{ data: TrafficReport }>('/admin/reporting/traffic', {
    params: query,
  })
  return trafficReportSchema.parse(response.data.data)
}

export const fetchProductSalesReport = async (
  query: ReportingQuery
): Promise<ProductSalesReport> => {
  const response = await apiClient.get<{ data: ProductSalesReport }>('/admin/reporting/products', {
    params: query,
  })
  return productSalesReportSchema.parse(response.data.data)
}
