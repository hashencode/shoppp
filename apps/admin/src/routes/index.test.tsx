import React from 'react'
import { ConfigProvider, DatePicker } from 'antd'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import { getAntdLocale } from './antd-locale'
import { templateRoutes } from './routes.config'

void React

describe('Ant Design locale', () => {
  it('uses locale-sensitive component copy for Chinese and English', () => {
    const { rerender } = render(
      <ConfigProvider locale={getAntdLocale('zh-CN')}>
        <DatePicker />
      </ConfigProvider>
    )

    expect(screen.getByPlaceholderText('请选择日期')).toBeTruthy()

    rerender(
      <ConfigProvider locale={getAntdLocale('en-US')}>
        <DatePicker />
      </ConfigProvider>
    )

    expect(screen.getByPlaceholderText('Select date')).toBeTruthy()
  })
})

describe('merchant navigation contract', () => {
  it('keeps Home standalone and the 21 module destinations in merchant task order', () => {
    const menu = templateRoutes.filter(({ inMenu }) => inMenu)
    expect(menu[0]).toMatchObject({
      path: '/dashboard',
      title: 'Home',
      menuMode: 'standalone',
      permission: 'reporting.read',
    })
    expect(menu[0]?.menuGroup).toBeUndefined()
    const groups = new Map<string, string[]>()
    for (const route of menu.slice(1)) {
      const paths = groups.get(route.menuGroup!) ?? []
      paths.push(route.path)
      groups.set(route.menuGroup!, paths)
    }
    expect([...groups]).toEqual([
      ['Orders', ['/orders', '/fulfillment']],
      ['Products', ['/catalog/products', '/catalog/collections', '/inventory', '/catalog/reviews']],
      ['Content', ['/content/pages', '/content/articles']],
      ['Online store', ['/storefront/themes', '/storefront/navigation']],
      ['Analytics', ['/reports/orders']],
      [
        'Settings',
        [
          '/settings/identity',
          '/settings/contact',
          '/settings/launch',
          '/settings/shipping',
          '/settings/policies',
        ],
      ],
      [
        'Staff and system',
        ['/access/users', '/access/roles', '/privacy', '/audit', '/operations/jobs'],
      ],
    ])
    for (const route of menu) {
      expect(route.menuTitle ?? route.title).toBe(route.title)
      expect(route.breadcrumb?.at(-1)).toBe(route.title)
    }
  })

  it('preserves the guide, form and detail deep links outside the menu', () => {
    expect(templateRoutes.filter(({ inMenu }) => !inMenu).map(({ path }) => path)).toEqual([
      '/welcome',
      '/orders/:reference',
      '/catalog/products/form',
      '/catalog/collections/form',
      '/content/pages/form',
      '/content/articles/form',
      '/storefront/themes/:draftId',
      '/settings/policies/form',
      '/access/users/:id',
      '/access/roles/:id',
      '*',
    ])
    expect(templateRoutes.find(({ path }) => path === '/welcome')?.permission).toBeNull()
    expect(templateRoutes.find(({ path }) => path === '/settings/policies/form')?.permission).toBe(
      'policies.read'
    )
  })
})
