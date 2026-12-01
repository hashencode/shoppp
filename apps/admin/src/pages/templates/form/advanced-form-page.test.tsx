import { render } from '../../../test/render-with-app'
import React from 'react'
import { screen } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import { MemoryRouter } from 'react-router-dom'
import { AdvancedFormPage } from './advanced-form-page'

void React

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

describe('AdvancedFormPage', () => {
  it('requires a paired effective date range', () => {
    const { container } = render(
      <MemoryRouter>
        <AdvancedFormPage />
      </MemoryRouter>
    )

    expect(screen.getByText('生效日期')).toBeTruthy()
    expect(container.querySelectorAll('.ant-picker-range input')).toHaveLength(2)
  })
})
