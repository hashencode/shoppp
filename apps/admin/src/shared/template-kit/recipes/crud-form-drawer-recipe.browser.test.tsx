// Shoppp: Localize typed API errors and confirmation dialogs without discarding form edits.
import React, { useState } from 'react'
import { App, Button, Form, Input, Modal } from 'antd'
import { cleanup, waitFor } from '@testing-library/react'
import { page } from '@rstest/browser'
import { afterEach, describe, expect, it } from '@rstest/core'
import { CrudFormDrawerRecipe } from './crud-form-drawer-recipe'
import { renderInLocale } from '../../../test/render-in-locale'
import { normalizeApiError } from '../../../infrastructure/http/api-client'

void React

afterEach(cleanup)

const Harness = ({
  longForm = false,
  initialName = '',
  failWrite = false,
}: {
  longForm?: boolean
  initialName?: string
  failWrite?: boolean
}) => {
  const [form] = Form.useForm<{ name: string }>()
  const [closed, setClosed] = useState(false)
  const [nestedOpen, setNestedOpen] = useState(false)
  const [writes, setWrites] = useState(0)
  return (
    <App>
      <output>请求次数：{writes}</output>
      {closed ? (
        <span>抽屉已关闭</span>
      ) : (
        <CrudFormDrawerRecipe
          spec={{
            form,
            title: '浏览器表单',
            successTitle: '保存成功',
            initialValues: { name: initialName },
            parsedMode: { ok: true, mode: 'add' },
            permissionDenied: false,
            detailLoading: false,
            detailError: null,
            saveLoading: false,
            isReadonly: false,
            onRetryDetail: () => undefined,
            onResetAll: () => form.resetFields(),
            hasUnsavedChanges: () => form.getFieldValue('name') !== initialName,
            onSubmit: async () => {
              setWrites((value) => value + 1)
              return failWrite
                ? { success: false, error: normalizeApiError(new Error('write failed')) }
                : { success: true }
            },
            onClose: () => setClosed(true),
            onSaved: async () => undefined,
            nestedModalOpen: nestedOpen,
            renderFields: () => (
              <>
                <Button onClick={() => setNestedOpen(true)}>选择关联记录</Button>
                {longForm ? <div style={{ height: 1800 }} /> : null}
                <Form.Item
                  name="name"
                  label="底部必填项"
                  rules={[{ required: true, message: '请输入底部必填项' }]}
                >
                  <Input />
                </Form.Item>
              </>
            ),
            renderAfterForm: (
              <Modal
                open={nestedOpen}
                title="关联记录"
                footer={null}
                onCancel={() => setNestedOpen(false)}
              >
                可选记录
              </Modal>
            ),
          }}
        />
      )}
    </App>
  )
}

describe('CrudFormDrawerRecipe browser behavior', () => {
  it('scrolls the drawer body to its first invalid field without making a write', async () => {
    renderInLocale(<Harness longForm />, 'zh-CN')
    await expect.element(page.getByRole('dialog', { name: '浏览器表单' })).toBeVisible()
    const body = document.querySelector('.ant-drawer-body') as HTMLElement
    expect(body.scrollTop).toBe(0)
    await page.getByRole('button', { name: /保\s*存/ }).click()
    await expect.element(page.getByText('请输入底部必填项')).toBeVisible()
    await waitFor(() => expect(body.scrollTop).toBeGreaterThan(1000), { timeout: 5000 })
    const input = document.querySelector('input') as HTMLElement
    const bounds = body.getBoundingClientRect()
    const fieldBounds = input.getBoundingClientRect()
    expect(fieldBounds.top).toBeGreaterThanOrEqual(bounds.top)
    expect(fieldBounds.bottom).toBeLessThanOrEqual(bounds.bottom)
    expect(document.querySelector('output')?.textContent).toBe('请求次数：0')
    expect(document.querySelector('.ant-alert-error')).toBeNull()
  })

  it('lets the nested Modal consume Escape before the clean outer drawer closes', async () => {
    renderInLocale(<Harness />, 'zh-CN')
    await page.getByRole('button', { name: '选择关联记录' }).click()
    await expect.element(page.getByRole('dialog', { name: '关联记录' })).toBeVisible()
    await page.getByRole('dialog', { name: '关联记录' }).press('Escape')
    await expect.element(page.getByRole('dialog', { name: '关联记录' })).not.toBeVisible()
    await expect.element(page.getByRole('dialog', { name: '浏览器表单' })).toBeVisible()
    await page.getByRole('dialog', { name: '浏览器表单' }).press('Escape')
    await expect.element(page.getByText('抽屉已关闭')).toBeVisible()
  })
  it('renders a 720px desktop drawer with reachable footer and waits for real exit motion', async () => {
    renderInLocale(<Harness initialName="代表性较长的记录名称用于核对完整内容" />, 'zh-CN')
    await expect.element(page.getByRole('dialog', { name: '浏览器表单' })).toBeVisible()
    const wrapper = document.querySelector('.ant-drawer-content-wrapper') as HTMLElement
    const body = document.querySelector('.ant-drawer-body') as HTMLElement
    const footer = document.querySelector('.ant-drawer-footer') as HTMLElement
    await waitFor(() => expect(Math.round(wrapper.getBoundingClientRect().width)).toBe(720))
    expect(window.innerWidth).toBeGreaterThanOrEqual(720)
    expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth)
    expect(footer.getBoundingClientRect().bottom).toBeLessThanOrEqual(window.innerHeight)
    await page.getByRole('dialog', { name: '浏览器表单' }).press('Escape')
    expect(wrapper.isConnected).toBe(true)
    expect(document.body.textContent).not.toContain('抽屉已关闭')
    await expect.element(page.getByText('抽屉已关闭')).toBeVisible()
    expect(wrapper.isConnected).toBe(false)
  })

  it('shows a centered error modal on write failure without discarding input or closing the drawer', async () => {
    renderInLocale(<Harness longForm failWrite />, 'zh-CN')
    await expect.element(page.getByRole('dialog', { name: '浏览器表单' })).toBeVisible()
    const body = document.querySelector('.ant-drawer-body') as HTMLElement
    body.scrollTop = body.scrollHeight
    expect(body.scrollTop).toBeGreaterThan(1000)
    await page.getByRole('textbox', { name: '底部必填项' }).fill('长表单输入')
    await page.getByRole('button', { name: /保\s*存/ }).click()
    const errorDialog = page.getByRole('dialog', { name: '保存失败' })
    await expect.element(errorDialog).toBeVisible()
    await waitFor(() => {
      const modal = document.querySelector('.ant-modal-confirm-error') as HTMLElement | null
      expect(modal).toBeTruthy()
      const rect = modal!.getBoundingClientRect()
      expect(Math.abs(rect.left + rect.width / 2 - window.innerWidth / 2)).toBeLessThanOrEqual(4)
      expect(Math.abs(rect.top + rect.height / 2 - window.innerHeight / 2)).toBeLessThanOrEqual(4)
    })
    expect(document.querySelector('.ant-drawer .ant-alert-error')).toBeNull()
    await errorDialog.press('Escape')
    await expect.element(errorDialog).not.toBeVisible()
    await expect.element(page.getByRole('dialog', { name: '浏览器表单' })).toBeVisible()
    expect((document.querySelector('input') as HTMLInputElement).value).toBe('长表单输入')
    expect(document.querySelector('output')?.textContent).toBe('请求次数：1')
  })

  it('shows a non-blocking top-right notification on save without a blocking modal', async () => {
    renderInLocale(<Harness />, 'zh-CN')
    await expect.element(page.getByRole('dialog', { name: '浏览器表单' })).toBeVisible()
    await page.getByRole('textbox', { name: '底部必填项' }).fill('保存值')
    await page.getByRole('button', { name: /保\s*存/ }).click()
    await expect.element(page.getByText('抽屉已关闭')).toBeVisible()
    await expect.element(page.getByText('保存成功')).toBeVisible()
    expect(
      document.querySelector('.ant-notification-topRight .ant-notification-notice-success')
    ).toBeTruthy()
    expect(document.querySelector('.ant-modal-confirm-success')).toBeNull()
  })
})
