// Shoppp tests use a session fixture to avoid contacting the real session API.
import React from 'react'
import { App } from 'antd'
import { AxiosHeaders } from 'axios'
import { apiClient } from '../../../infrastructure/http/api-client'
import { cleanup, render, waitFor } from '@testing-library/react'
import { page } from '@rstest/browser'
import { afterEach, describe, expect, it, rs } from '@rstest/core'
import { MemoryRouter } from 'react-router-dom'
import { AuthTestProvider } from '../../../test/auth-context-fixture'
import { ThemeProvider } from '../../../shared/contexts/theme-context'
import { TableQueryPage } from './table-query-page'
import '../../../index.css'

void React
afterEach(() => {
  cleanup()
  rs.restoreAllMocks()
})

describe('TableQueryPage desktop detail drawer', () => {
  it('uses the same 720px width for a non-form drawer without adding submit actions', async () => {
    // Browser Mode 不支持模块 mock；仅替换示例 API 响应，真实页面/portal/CSS 仍运行。
    rs.spyOn(apiClient, 'get').mockResolvedValue({
      data: {
        data: [
          {
            key: 'desktop-detail',
            name: '桌面示例规则完整名称',
            desc: '代表性说明内容用于检查抽屉详情的完整阅读',
            callNo: 123456,
            status: 1,
            updatedAt: '2026-10-14T00:00:00Z',
          },
        ],
      },
      status: 200,
      statusText: 'OK',
      headers: {},
      config: { headers: new AxiosHeaders() },
    })
    render(
      <MemoryRouter>
        <AuthTestProvider>
          <ThemeProvider>
            <App>
              <TableQueryPage />
            </App>
          </ThemeProvider>
        </AuthTestProvider>
      </MemoryRouter>
    )
    await expect.element(page.getByRole('button', { name: '桌面示例规则完整名称' })).toBeVisible()
    const listCard = document.querySelector('.ant-card') as HTMLElement
    const queryForm = listCard.querySelector('form') as HTMLElement
    expect(document.querySelectorAll('.ant-card')).toHaveLength(1)
    expect(queryForm).toBeTruthy()
    const queryRegion = queryForm.parentElement as HTMLElement
    expect(getComputedStyle(queryRegion).padding).toBe('16px')
    expect(getComputedStyle(queryRegion).borderBottomWidth).toBe('1px')
    const listRegion = listCard.querySelector('.ant-table-wrapper')?.parentElement as HTMLElement
    expect(getComputedStyle(listRegion).padding).toBe('16px')
    await page.getByRole('button', { name: '桌面示例规则完整名称' }).click()
    await expect.element(page.getByRole('dialog', { name: '桌面示例规则完整名称' })).toBeVisible()
    const wrapper = document.querySelector('.ant-drawer-content-wrapper') as HTMLElement
    const body = document.querySelector('.ant-drawer-body') as HTMLElement
    expect(window.innerWidth).toBeGreaterThanOrEqual(720)
    await waitFor(() => expect(Math.round(wrapper.getBoundingClientRect().width)).toBe(720))
    expect(body.textContent).toContain('代表性说明内容用于检查抽屉详情的完整阅读')
    expect(body.textContent).toContain('123456')
    expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth)
    expect(wrapper.querySelector('form')).toBeNull()
    expect(wrapper.querySelector('.ant-drawer-footer')).toBeNull()
  })
})
