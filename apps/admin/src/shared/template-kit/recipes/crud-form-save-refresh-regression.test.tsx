// Shoppp: Exercise Shoppp’s session, localized API errors and stale-row recovery after saving.
import React, { useState } from 'react'
import { App, Button, Form, Input } from 'antd'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from '@rstest/core'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { MemoryRouter } from 'react-router-dom'
import { ThemeProvider } from '../../contexts/theme-context'
import { AuthTestProvider } from '../../../test/auth-context-fixture'
import { normalizeApiError } from '../../../infrastructure/http/api-client'
import { CrudFormDrawerRecipe } from './crud-form-drawer-recipe'
import { StandardListPageRecipe } from './standard-list-page-recipe'
import type { StandardListPageSpec } from '../specs/standard-list-page-spec'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener() {},
      removeListener() {},
      addEventListener() {},
      removeEventListener() {},
      dispatchEvent: () => false,
    }),
  })
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

type Values = { id: number; name: string; note: string }
type Filters = { name?: string; current?: number; size?: number }
type Row = { id: number; name: string }
type Response = { records: Row[]; current: number; size: number; total: number }
const endpoint = 'https://form-regression.invalid/records'
const reads: Filters[] = []
const writes: unknown[] = []
let savedName = '保存前记录'
let failRead = false
let failWrite = false
let releaseWrite: (() => void) | undefined
let pendingWrite: Promise<void> | undefined
const server = setupServer(
  http.get(endpoint, ({ request }) => {
    const params = new URL(request.url).searchParams
    const filters = {
      name: params.get('name') || undefined,
      current: Number(params.get('current')),
      size: Number(params.get('size')),
    }
    reads.push(filters)
    if (failRead) return HttpResponse.json({ message: '读取列表失败' }, { status: 500 })
    return HttpResponse.json({
      records: [{ id: 7, name: savedName }],
      current: filters.current,
      size: filters.size,
      total: 100,
    })
  }),
  http.put(endpoint, async ({ request }) => {
    const payload = (await request.json()) as Values
    writes.push(payload)
    await pendingWrite
    if (failWrite) return HttpResponse.json({ message: '写入失败' }, { status: 500 })
    savedName = payload.name
    return HttpResponse.json({ success: true })
  })
)

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterAll(() => server.close())
beforeEach(() => {
  reads.length = 0
  writes.length = 0
  savedName = '保存前记录'
  failRead = false
  failWrite = false
  pendingWrite = undefined
  releaseWrite = undefined
})
afterEach(() => server.resetHandlers())

const Editor = ({ reload, onClose }: { reload: () => Promise<void>; onClose: () => void }) => {
  const [form] = Form.useForm<Values>()
  return (
    <CrudFormDrawerRecipe
      spec={{
        title: '回归编辑',
        successTitle: '回归保存成功',
        form,
        parsedMode: { ok: true, mode: 'modify', resourceKey: '7' },
        modeView: { mode: 'modify', canEdit: true, canFetch: true, showActions: true },
        initialValues: { id: 7, name: savedName, note: '隐藏字段原值' },
        permissionDenied: false,
        detailLoading: false,
        detailError: null,
        saveLoading: false,
        isReadonly: false,
        hasUnsavedChanges: () => form.getFieldValue('name') !== savedName,
        onClose,
        onSaved: reload,
        onRetryDetail() {},
        onResetAll: () => form.resetFields(),
        onSubmit: async (values) => {
          const response = await fetch(endpoint, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(values),
          })
          return response.ok
            ? { success: true }
            : { success: false, error: normalizeApiError(new Error('写入失败')) }
        },
        renderFields: () => (
          <>
            <Form.Item name="id" hidden>
              <Input />
            </Form.Item>
            <Form.Item name="note" hidden>
              <Input />
            </Form.Item>
            <Form.Item
              name="name"
              label="记录名称"
              rules={[{ required: true, message: '请输入记录名称' }]}
            >
              <Input />
            </Form.Item>
          </>
        ),
      }}
    />
  )
}

const Harness = () => {
  const [reloadAfterSave, setReloadAfterSave] = useState<(() => Promise<void>) | null>(null)
  const spec: StandardListPageSpec<{ name?: string }, Filters, Response, Row, Error> = {
    pageTitle: '回归列表',
    tableId: 'form-save-refresh-regression',
    formRoute: '/unused',
    initialFilters: {},
    toFilters: (values) => ({ name: values.name?.trim() || undefined }),
    filterFields: [
      { type: 'input', name: 'name', label: '列表筛选', inputProps: { placeholder: '列表筛选' } },
    ],
    pagination: { defaultPageSize: 20 },
    request: async (filters) => {
      const params = new URLSearchParams({
        name: filters.name ?? '',
        current: String(filters.current),
        size: String(filters.size),
      })
      const response = await fetch(`${endpoint}?${params}`)
      if (!response.ok) throw new Error('读取列表失败')
      return response.json() as Promise<Response>
    },
    selectItems: (response) => response?.records ?? [],
    buildColumns: () => [{ key: 'name', title: '名称' }],
    buildTableNode: ({ dataSource, current, pageSize, onPageChange, reload }) => (
      <>
        <output data-testid="page-state">
          {current}/{pageSize}
        </output>
        <span data-testid="row-name">{dataSource[0]?.name}</span>
        <Button onClick={() => onPageChange(3, 20)}>转到第三页</Button>
        <Button onClick={() => setReloadAfterSave(() => reload)}>编辑记录</Button>
      </>
    ),
  }
  return (
    <MemoryRouter>
      <AuthTestProvider>
        <ThemeProvider>
          <App>
            <StandardListPageRecipe spec={spec} />
            {reloadAfterSave ? (
              <Editor reload={reloadAfterSave} onClose={() => setReloadAfterSave(null)} />
            ) : null}
          </App>
        </ThemeProvider>
      </AuthTestProvider>
    </MemoryRouter>
  )
}

const openFilteredThirdPage = async () => {
  render(<Harness />)
  await screen.findByText('保存前记录')
  fireEvent.change(screen.getByPlaceholderText('列表筛选'), { target: { value: '已查询条件' } })
  fireEvent.click(screen.getByRole('button', { name: /查\s*询/ }))
  await waitFor(() => expect(reads.at(-1)).toEqual({ name: '已查询条件', current: 1, size: 20 }))
  fireEvent.click(screen.getByRole('button', { name: '转到第三页' }))
  await waitFor(() => expect(reads.at(-1)).toEqual({ name: '已查询条件', current: 3, size: 20 }))
  await waitFor(() =>
    expect((screen.getByRole('button', { name: '编辑记录' }) as HTMLButtonElement).disabled).toBe(false)
  )
  fireEvent.change(screen.getByPlaceholderText('列表筛选'), { target: { value: '尚未查询的草稿' } })
  fireEvent.click(screen.getByRole('button', { name: '编辑记录' }))
  const drawer = await screen.findByRole('dialog', { name: '回归编辑' })
  fireEvent.change(within(drawer).getByLabelText('记录名称'), { target: { value: '保存后记录' } })
  return { drawer, initialReads: reads.length }
}

describe('Drawer save and current list refresh through the network boundary', () => {
  it('sends all registered fields and refreshes the submitted filter and third page once with a non-blocking notification', async () => {
    const { drawer, initialReads } = await openFilteredThirdPage()
    fireEvent.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    await waitFor(() => expect(screen.getByTestId('row-name').textContent).toBe('保存后记录'), {
      timeout: 12000,
    })
    expect(writes).toEqual([{ id: 7, name: '保存后记录', note: '隐藏字段原值' }])
    expect(reads.slice(initialReads)).toEqual([{ name: '已查询条件', current: 3, size: 20 }])
    expect(screen.getByTestId('page-state').textContent).toBe('3/20')
    expect((screen.getByPlaceholderText('列表筛选') as HTMLInputElement).value).toBe(
      '尚未查询的草稿'
    )
    await waitFor(() => {
      const notice = document.querySelector('.ant-notification-notice-success') as HTMLElement | null
      expect(notice).toBeTruthy()
      expect(within(notice!).getByText('回归保存成功')).toBeTruthy()
    })
    expect(document.querySelector('.ant-modal-confirm-success')).toBeNull()
    const closeNotice = document.querySelector('.ant-notification-notice-close') as HTMLElement | null
    if (closeNotice) fireEvent.click(closeNotice)
    expect(reads).toHaveLength(initialReads + 1)
    expect(writes).toHaveLength(1)
  }, 20000)

  it('keeps successful writes separate from failed list reads and retries only the same list query', async () => {
    const { drawer, initialReads } = await openFilteredThirdPage()
    failRead = true
    fireEvent.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    expect(await screen.findByText('读取列表失败')).toBeTruthy()
    expect(screen.getByTestId('row-name').textContent).toBe('保存前记录')
    expect(writes).toHaveLength(1)
    expect(reads).toHaveLength(initialReads + 1)
    expect(screen.queryByText('保存失败')).toBeNull()
    await waitFor(() => {
      expect(document.querySelector('.ant-notification-notice-success')).toBeTruthy()
    })
    expect(document.querySelector('.ant-modal-confirm-success')).toBeNull()
    failRead = false
    fireEvent.click(screen.getByRole('button', { name: '重新加载' }))
    await waitFor(() => expect(screen.getByTestId('row-name').textContent).toBe('保存后记录'))
    expect(writes).toHaveLength(1)
    expect(reads.slice(initialReads)).toEqual([
      { name: '已查询条件', current: 3, size: 20 },
      { name: '已查询条件', current: 3, size: 20 },
    ])
    expect(screen.getByTestId('page-state').textContent).toBe('3/20')
  }, 20000)

  it('retains input after a failed write without refreshing, then allows one explicit retry', async () => {
    const { drawer, initialReads } = await openFilteredThirdPage()
    failWrite = true
    fireEvent.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    expect(await screen.findAllByText('保存失败')).not.toHaveLength(0)
    const errorModal = document.querySelector('.ant-modal-confirm-error') as HTMLElement | null
    expect(errorModal).toBeTruthy()
    expect(document.querySelector('.ant-drawer .ant-alert-error')).toBeNull()
    expect((within(drawer).getByLabelText('记录名称') as HTMLInputElement).value).toBe('保存后记录')
    expect(writes).toHaveLength(1)
    expect(reads).toHaveLength(initialReads)
    fireEvent.click(within(errorModal!).getByRole('button', { name: /确\s*认/ }))
    await waitFor(() => {
      const leaving = document.querySelector('.ant-modal-confirm-error') as HTMLElement | null
      if (leaving) {
        fireEvent.animationEnd(leaving)
        fireEvent.transitionEnd(leaving)
      }
      expect(document.querySelector('.ant-modal-confirm-error')).toBeNull()
    })
    failWrite = false
    const saveButton = within(drawer).getByRole('button', { name: /保\s*存/ }) as HTMLButtonElement
    await waitFor(() => expect(saveButton.disabled).toBe(false))
    fireEvent.click(saveButton)
    await waitFor(() => expect(screen.getByTestId('row-name').textContent).toBe('保存后记录'))
    expect(writes).toEqual([
      { id: 7, name: '保存后记录', note: '隐藏字段原值' },
      { id: 7, name: '保存后记录', note: '隐藏字段原值' },
    ])
    expect(reads).toHaveLength(initialReads + 1)
  }, 20000)

  it('blocks invalid values and duplicate pending submissions without extra writes or refreshes', async () => {
    const { drawer, initialReads } = await openFilteredThirdPage()
    fireEvent.change(within(drawer).getByLabelText('记录名称'), { target: { value: '' } })
    fireEvent.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    expect(await screen.findByText('请输入记录名称')).toBeTruthy()
    expect(writes).toHaveLength(0)
    expect(reads).toHaveLength(initialReads)
    expect(screen.queryByText('保存失败')).toBeNull()
    pendingWrite = new Promise<void>((resolve) => {
      releaseWrite = resolve
    })
    fireEvent.change(within(drawer).getByLabelText('记录名称'), { target: { value: '保存后记录' } })
    const form = drawer.querySelector('form') as HTMLFormElement
    fireEvent.submit(form)
    fireEvent.submit(form)
    await waitFor(() => expect(writes).toHaveLength(1))
    expect(reads).toHaveLength(initialReads)
    fireEvent.click(drawer.querySelector('.ant-drawer-close') as HTMLButtonElement)
    expect(screen.getByRole('dialog', { name: '回归编辑' })).toBeTruthy()
    releaseWrite?.()
    await waitFor(() => expect(screen.getByTestId('row-name').textContent).toBe('保存后记录'))
    expect(writes).toHaveLength(1)
    expect(reads).toHaveLength(initialReads + 1)
  }, 20000)
})
