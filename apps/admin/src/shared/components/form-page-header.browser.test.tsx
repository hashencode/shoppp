// Shoppp: The localized Back action must be reachable and usable from the keyboard.
import React from 'react'
import { page } from '@rstest/browser'
import { afterEach, expect, it, rstest } from '@rstest/core'
import { cleanup, render } from '@testing-library/react'
import { PageHeaderWithBack } from './form-page-header'

void React

afterEach(cleanup)

it('focuses Back in tab order and activates it with Enter and Space without submitting the form', async () => {
  const onBack = rstest.fn()
  const onSubmit = rstest.fn((event: React.FormEvent) => event.preventDefault())
  render(
    <form onSubmit={onSubmit}>
      <input aria-label="Before" />
      <PageHeaderWithBack title="编辑记录" onBack={onBack} />
    </form>
  )

  await page.getByRole('textbox', { name: 'Before' }).press('Tab')
  const back = page.getByRole('button', { name: '返回' })
  await expect.element(back).toBeFocused()
  await back.press('Enter')
  expect(onBack).toHaveBeenCalledTimes(1)
  await back.press('Space')
  expect(onBack).toHaveBeenCalledTimes(2)
  expect(onSubmit).not.toHaveBeenCalled()
})
