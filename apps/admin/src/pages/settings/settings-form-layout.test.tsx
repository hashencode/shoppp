import React from 'react'
import { render, screen } from '@testing-library/react'
import { expect, it } from '@rstest/core'
import { RoutePageMetaProvider } from '../../shared/layout/route-page-meta-context'
import { SettingsFormLayout } from './settings-form-layout'

void React

it('uses the current route title without adding a return control or replacing the form', () => {
  const page = (title: string) => (
    <RoutePageMetaProvider value={{ title, breadcrumbItems: [] }}>
      <SettingsFormLayout>
        <label>
          Name
          <input defaultValue="Saved" />
        </label>
      </SettingsFormLayout>
    </RoutePageMetaProvider>
  )
  const { rerender } = render(page('Store details'))
  const field = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' })
  field.value = 'Draft'
  rerender(page('店铺资料'))

  expect(screen.getAllByRole('heading')).toHaveLength(1)
  expect(screen.getByRole('heading', { name: '店铺资料' })).toBeTruthy()
  expect(screen.queryByRole('link')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.queryByLabelText(/返回|back/i)).toBeNull()
  expect(field.isConnected && field.value === 'Draft').toBe(true)
})
