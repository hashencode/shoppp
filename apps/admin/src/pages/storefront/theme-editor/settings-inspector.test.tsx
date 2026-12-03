import React from 'react'
import { MemoryRouter } from 'react-router-dom'
import { fireEvent, screen } from '@testing-library/react'
import { describe, expect, it, rs } from '@rstest/core'
import type { AdminPermission } from '@shoppp/contracts'
import { AuthTestProvider } from '../../../test/auth-context-fixture'
import { renderInLocale } from '../../../test/render-in-locale'
import { SettingsInspector } from './settings-inspector'

void React
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

type InspectorProps = React.ComponentProps<typeof SettingsInspector>
function renderInspector(props: Partial<InspectorProps>, permissions: AdminPermission[] = []) {
  return renderInLocale(
    <MemoryRouter>
      <AuthTestProvider role="content_operator" permissions={permissions}>
        <SettingsInspector
          regionType="fashion-store.shell"
          instanceId="shared-shell"
          definitions={[]}
          settings={{}}
          bindings={[]}
          resources={[]}
          storeLoaded
          disabled={false}
          block={false}
          onChange={rs.fn()}
          onReference={rs.fn()}
          {...props}
        />
      </AuthTestProvider>
    </MemoryRouter>
  )
}

const menuProps: Partial<InspectorProps> = {
  definitions: [
    { id: 'header-menu', label: 'Header menu', kind: 'navigation-reference', required: false },
  ],
  menus: [
    { id: 'navigation.main', placement: 'header' },
    { id: 'navigation.secondary', placement: 'footer' },
  ],
  settings: { 'header-menu': { kind: 'navigation', id: 'navigation.secondary' } },
}

describe('editor section settings', () => {
  it('shows the selected menu by its merchant name and opens that menu for editing', () => {
    const change = rs.fn()
    renderInspector({ ...menuProps, onChange: change }, ['navigation.read', 'navigation.write'])
    expect(screen.queryByText(/navigation\.secondary/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Edit menu' }).getAttribute('href')).toBe(
      '/storefront/navigation?placement=footer'
    )
    fireEvent.mouseDown(screen.getByRole('combobox', { name: 'Header menu' }))
    fireEvent.click(
      screen.getByText('Header menu', { selector: '.ant-select-item-option-content' })
    )
    expect(change).toHaveBeenCalledWith('header-menu', {
      kind: 'navigation',
      id: 'navigation.main',
    })
  })
  it('permits choosing a published menu with navigation read access and hides the editor link', () => {
    renderInspector(menuProps, ['navigation.read'])
    expect(screen.getByRole('combobox', { name: 'Header menu' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Edit menu' })).toBeNull()
  })
  it('labels the policy selector directly and shows when the store has no link targets', () => {
    renderInspector({
      definitions: [
        {
          id: 'footer-legal-link',
          label: 'Footer legal link',
          kind: 'link',
          required: false,
          allowedTargets: ['policy'],
        },
      ],
    })
    const control = screen.getByRole('combobox', { name: 'Footer legal link' })
    expect(screen.getByText('Footer legal link', { selector: 'label' }).getAttribute('for')).toBe(
      control.id
    )
    expect((control as HTMLInputElement).disabled).toBe(true)
    expect(screen.queryByText('Destination')).toBeNull()
    expect(screen.getByText('No available destinations')).toBeTruthy()
  })
  it('does not expose menu selections without navigation read access', () => {
    renderInspector(menuProps)
    expect(screen.queryByRole('combobox')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
  })
  it('links the previewed published article to its content editor without offering unrelated theme fields', () => {
    renderInspector(
      {
        regionType: 'fashion-store.content',
        instanceId: 'article-page',
        definitions: [
          {
            id: 'about.heading',
            kind: 'text',
            label: 'About us title',
            default: 'About us',
            maxLength: 120,
            required: false,
          },
        ],
        previewPath: '/magazine/linen',
        resources: [
          { kind: 'article', id: 'article.linen', path: '/magazine/linen', label: 'Linen care' },
        ],
      },
      ['content.read', 'content.write']
    )
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(screen.getByRole('link', { name: 'Edit article' }).getAttribute('href')).toBe(
      '/content/articles/form?mode=modify&id=article.linen'
    )
  })
  it.each([
    { permissions: ['catalog.read', 'catalog.write'], editable: true },
    { permissions: ['catalog.read'], editable: false },
  ] as const)('links the selected product only for catalog editors ($editable)', ({ permissions, editable }) => {
    renderInspector({
      regionType: 'fashion-store.product', previewPath: '/products/b', storeLoaded: true,
      resources: [
        { kind: 'product', id: 'product-a', path: '/products/a', label: 'First' },
        { kind: 'product', id: 'product-b', path: '/products/b', label: 'Second' },
      ],
    }, [...permissions])
    const link = screen.queryByRole('link', { name: 'Edit product' })
    if (editable) {
      expect(link?.getAttribute('href')).toBe('/catalog/products/form?mode=modify&id=product-b')
      expect(link?.getAttribute('target')).toBe('_blank')
    } else {
      expect(link).toBeNull()
    }
  })

})
