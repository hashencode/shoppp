import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import { renderInLocale } from '../../test/render-in-locale'
import { CollectionBlockedDependencies } from './collection-blocked-dependencies'

void React

describe('CollectionBlockedDependencies', () => {
  it('shows the menu, item label and version with the permitted repair link', () => {
    renderInLocale(
      <CollectionBlockedDependencies
        backlinks={[
          {
            fieldPath: 'items.nav-1.target',
            href: '/storefront/navigation?placement=footer',
            placement: 'footer',
            itemLabel: 'New arrivals',
            id: 'header',
            type: 'navigation-menu',
            version: 3,
          },
        ]}
      />
    )
    expect(screen.getByText('Footer menu · New arrivals · Version 3')).toBeTruthy()
    expect(screen.queryByText(/items.nav-1.target/)).toBeNull()
    expect(screen.getByRole('link', { name: 'Repair reference' }).getAttribute('href')).toBe(
      '/storefront/navigation?placement=footer'
    )
  })

  it('does not invent a deep link when diagnostics are permission-filtered', () => {
    renderInLocale(
      <CollectionBlockedDependencies
        backlinks={[
          { fieldPath: 'items.nav-1.target', id: 'header', type: 'navigation-menu', version: 3 },
        ]}
      />
    )
    expect(screen.queryByRole('link', { name: 'Repair reference' })).toBeNull()
  })
})
