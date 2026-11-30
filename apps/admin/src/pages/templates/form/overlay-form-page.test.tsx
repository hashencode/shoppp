import React from 'react'
import { App, ConfigProvider } from 'antd'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import { MemoryRouter } from 'react-router-dom'
import { AuthProvider } from '../../../infrastructure/auth/auth-context'
import { useAuth } from '../../../infrastructure/auth/use-auth'
import { OverlayFormPage } from './overlay-form-page'

void React

if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  })
}
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
}

const RoleSwitch = () => {
  const { setRole } = useAuth()
  return <button onClick={() => setRole('viewer')}>切换只读用户</button>
}

const renderPage = () =>
  render(
    <MemoryRouter>
      <AuthProvider>
        <ConfigProvider theme={{ token: { motion: false } }}>
          <App>
            <RoleSwitch />
            <OverlayFormPage />
          </App>
        </ConfigProvider>
      </AuthProvider>
    </MemoryRouter>
  )

describe('OverlayFormPage', () => {
  it('creates a record through the Drawer and refreshes before success confirmation', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '新增记录' }))
    const drawer = await screen.findByRole('dialog', { name: '新增记录' })
    fireEvent.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    expect(await within(drawer).findByText('请输入名称')).toBeTruthy()
    expect(screen.queryByText('保存失败')).toBeNull()
    fireEvent.change(within(drawer).getByLabelText('名称'), { target: { value: ' 新增演示记录 ' } })
    fireEvent.change(within(drawer).getByLabelText('备注'), { target: { value: '完整备注' } })
    fireEvent.click(within(drawer).getByRole('button', { name: /保\s*存/ }))
    expect(await screen.findAllByText('记录创建成功')).toBeTruthy()
    expect(screen.getByRole('cell', { name: '新增演示记录' })).toBeTruthy()
    expect(screen.getByRole('cell', { name: '完整备注' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '新增记录' })).toBeNull())
  }, 12000)

  it('hydrates modify, preserves continued editing, and resets to the loaded payload', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '编辑' }))
    const drawer = await screen.findByRole('dialog', { name: '编辑记录' })
    const name = (await within(drawer).findByLabelText('名称')) as HTMLInputElement
    await waitFor(() => expect(name.value).toBe('示例记录'))
    fireEvent.change(name, { target: { value: '暂未保存' } })
    fireEvent.click(drawer.querySelector('.ant-drawer-close') as HTMLButtonElement)
    fireEvent.click(await screen.findByRole('button', { name: '继续编辑' }))
    await waitFor(() => expect(screen.queryAllByText('存在未保存的修改')).toHaveLength(0))
    expect(name.value).toBe('暂未保存')
    fireEvent.click(within(drawer).getByRole('button', { name: /重\s*置/ }))
    fireEvent.click(await screen.findByRole('button', { name: /确\s*认/ }))
    await waitFor(() =>
      expect((within(drawer).getByLabelText('名称') as HTMLInputElement).value).toBe('示例记录')
    )
    fireEvent.click(drawer.querySelector('.ant-drawer-close') as HTMLButtonElement)
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '编辑记录' })).toBeNull())
    expect(screen.queryAllByText('存在未保存的修改')).toHaveLength(0)
  }, 12000)

  it('reuses readonly fields and hides ordinary writes for the demo viewer', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '切换只读用户' }))
    expect(screen.queryByRole('button', { name: '新增记录' })).toBeNull()
    expect(screen.queryByRole('button', { name: '编辑' })).toBeNull()
    expect(screen.queryByRole('button', { name: '更名' })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '查看' }))
    const drawer = await screen.findByRole('dialog', { name: '查看记录' })
    const input = (await within(drawer).findByLabelText('名称')) as HTMLInputElement
    await waitFor(() => expect(input.value).toBe('示例记录'))
    expect(input.disabled).toBe(true)
    expect(within(drawer).queryByRole('button', { name: /保\s*存/ })).toBeNull()
    fireEvent.submit(drawer.querySelector('form') as HTMLFormElement)
    expect(screen.getByRole('cell', { name: '示例记录' })).toBeTruthy()
  }, 12000)

  it('uses one-mode lightweight Modal with one submit and retains the other stored fields', async () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: '更名' }))
    const dialog = await screen.findByRole('dialog', { name: '更名记录' })
    const input = (await within(dialog).findByLabelText('名称')) as HTMLInputElement
    await waitFor(() => expect(input.value).toBe('示例记录'))
    expect(within(dialog).queryByRole('button', { name: /取\s*消|重\s*置/ })).toBeNull()
    expect(within(dialog).getAllByRole('button', { name: /保\s*存/ })).toHaveLength(1)
    fireEvent.change(input, { target: { value: '更名后的记录' } })
    fireEvent.click(within(dialog).getByRole('button', { name: /保\s*存/ }))
    await screen.findByText('记录更名成功')
    expect(screen.getByRole('cell', { name: '更名后的记录' })).toBeTruthy()
    expect(screen.getByRole('cell', { name: '用于日常维护的示例备注' })).toBeTruthy()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: '更名记录' })).toBeNull())
  }, 12000)
})
