import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from '@rstest/core'

const readSource = (relativePath: string) =>
  readFileSync(join(process.cwd(), relativePath), 'utf8')

describe('form validation guardrails', () => {
  it('keeps advanced full-page forms configured to scroll to the first error', () => {
    const source = readSource('src/pages/templates/form/advanced-form-page.tsx')

    expect(source).toContain('scrollToFirstError={FORM_ERROR_SCROLL_OPTIONS}')
  })

  it('uses shared scrolling and structural error handling in step forms', () => {
    const source = readSource('src/pages/templates/form/step-form-page.tsx')

    expect(source).toContain('validateFieldsWithScroll')
    expect(source).toContain('isFormValidationError')
    expect(source).not.toMatch(/\bform\.validateFields\(/)
  })
})
