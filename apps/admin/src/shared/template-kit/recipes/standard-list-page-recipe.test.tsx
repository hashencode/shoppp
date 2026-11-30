import { render } from '../../../test/render-with-app'
import React from 'react'
import { ADMIN_PERMISSION_KEYS, type AdminPermission } from '@shoppp/contracts'
import { act, fireEvent, screen, waitFor } from '@testing-library/react'
import { describe, expect, it } from '@rstest/core'
import type { TablePaginationConfig } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { AuthTestProvider } from '../../../test/auth-context-fixture'
import { ThemeProvider } from '../../contexts/theme-context'
<<<<<<< shoppp
||||||| base
import type { Role } from '../../types/roles'
=======
import { ListRowActions } from '../../components/list-row-actions'
import type { Role } from '../../types/roles'
>>>>>>> template
import { StandardListPageRecipe } from './standard-list-page-recipe'
import type { StandardListPageSpec } from '../specs/standard-list-page-spec'
import {
  ALL_DATA_PAGE_SIZE,
  VIRTUAL_SCROLL_PAGE_SIZE_THRESHOLD,
} from '../../hooks/use-standard-pagination'

void React

if (!window.matchMedia) {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }),
  })
}

if (!window.ResizeObserver) {
  class ResizeObserverMock {
    observe() {}
    unobserve() {}
    disconnect() {}
  }

  window.ResizeObserver = ResizeObserverMock as unknown as typeof ResizeObserver
}

type FilterValues = {
  name?: string
}

type RequestFilters = {
  name?: string
  current?: number
  size?: number
}

type Response = {
  data: Array<{ id: number; name: string }>
  current: number
  size: number
  total: number
}

type VirtualScrollSnapshot = {
  enabled: boolean
  scroll: {
    x: number
    y: number
  }
}

const renderWithTheme = (
  node: React.ReactNode,
  permissions: readonly AdminPermission[] = ADMIN_PERMISSION_KEYS
) => {
  return render(
    <AuthTestProvider role="test_operator" permissions={permissions}>
      <ThemeProvider>{node}</ThemeProvider>
    </AuthTestProvider>
  )
}

describe('StandardListPageRecipe', () => {
  it('supports list-only specs without a form route', async () => {
    const originalOpen = window.open
    const openCalls: unknown[][] = []
    window.open = ((...args: unknown[]) => {
      openCalls.push(args)
      return null
    }) as typeof window.open
    let capturedOpenFormPage: (() => void) | undefined
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '只读列表',
      tableId: 'recipe-test-list-without-form-route',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({ data: [{ id: 1, name: 'demo' }], current: 1, size: 10, total: 1 }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: ({ openFormPage }) => {
        capturedOpenFormPage = () => openFormPage('modify', '1')
        return []
      },
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name}</div>,
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await screen.findByText('demo')
    const heading = screen.getByRole('heading', { level: 4, name: '只读列表' })
    expect(screen.getAllByRole('heading', { level: 4 })).toHaveLength(1)
    expect(heading.classList.contains('!mb-1')).toBe(true)
    expect(heading.closest('.space-y-4')?.classList.contains('pb-20')).toBe(true)
    expect(() => capturedOpenFormPage?.()).not.toThrow()
    expect(openCalls).toHaveLength(0)
    window.open = originalOpen
  })

  it('separates visible initial form values from initial request filters', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '初始筛选',
      tableId: 'recipe-test-list-initial-form-values',
      initialFilters: { name: 'request-baseline' },
      initialFormValues: { name: 'visible-baseline' },
      toFilters: (values) => ({ name: values.name }),
      request: async (filters) => {
        requestCalls.push(filters)
        return { data: [{ id: 1, name: filters.name ?? 'empty' }], current: 1, size: 10, total: 1 }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [
        { type: 'input', name: 'name', label: '名称', inputProps: { placeholder: '名称' } },
      ],
      buildColumns: () => [],
      buildTableNode: ({ dataSource }) => (
        <div data-testid="initial-values-row">{dataSource[0]?.name}</div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => expect(requestCalls).toHaveLength(1))
    expect(requestCalls[0]).toMatchObject({ name: 'request-baseline' })
    expect((screen.getByPlaceholderText('名称') as HTMLInputElement).value).toBe('visible-baseline')

    fireEvent.change(screen.getByPlaceholderText('名称'), { target: { value: 'draft' } })
    fireEvent.click(screen.getByRole('button', { name: /重\s*置/ }))

    await waitFor(() => expect(requestCalls).toHaveLength(2))
    expect(requestCalls[1]).toMatchObject({ name: 'request-baseline' })
    expect((screen.getByPlaceholderText('名称') as HTMLInputElement).value).toBe('visible-baseline')
  })

  it('exposes committed filters to toolbar and table extension renderers', async () => {
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '已提交筛选',
      tableId: 'recipe-test-list-applied-filters',
      initialFilters: { name: 'initial' },
      initialFormValues: { name: 'initial' },
      toFilters: (values) => ({ name: values.name?.trim() }),
      request: async (filters) => ({
        data: [{ id: 1, name: filters.name ?? 'empty' }],
        current: 1,
        size: 10,
        total: 1,
      }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [
        { type: 'input', name: 'name', label: '名称', inputProps: { placeholder: '筛选名称' } },
      ],
      toolbarExtra: ({ appliedFilters }) => (
        <span data-testid="toolbar-filter">{appliedFilters.name}</span>
      ),
      toolbarExtraVisible: true,
      buildColumns: () => [],
      buildTableNode: ({ appliedFilters }) => (
        <div data-testid="table-filter">{appliedFilters.name}</div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await screen.findByText('initial')
    fireEvent.change(screen.getByPlaceholderText('筛选名称'), { target: { value: 'draft' } })
    expect(screen.getByTestId('toolbar-filter').textContent).toBe('initial')
    expect(screen.getByTestId('table-filter').textContent).toBe('initial')

    fireEvent.click(screen.getByRole('button', { name: /查\s*询/ }))
    await waitFor(() => expect(screen.getByTestId('toolbar-filter').textContent).toBe('draft'))
    await waitFor(() => expect(screen.getByTestId('table-filter').textContent).toBe('draft'), {
      timeout: 3_000,
    })
  })

  it('hides mismatched rows behind a blocking error when a replacement query fails', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '替换查询错误',
      tableId: 'recipe-test-list-replacement-error',
      initialFilters: { name: 'initial' },
      initialFormValues: { name: 'initial' },
      toFilters: (values) => ({ name: values.name }),
      request: async (filters) => {
        requestCalls.push(filters)
        if (filters.name === 'broken') {
          throw new Error('replacement failed')
        }
        return { data: [{ id: 1, name: 'old-row' }], current: 1, size: 10, total: 1 }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [
        {
          type: 'input',
          name: 'name',
          label: '名称',
          inputProps: { placeholder: '替换筛选' },
        },
      ],
      buildColumns: () => [],
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name}</div>,
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)
    await screen.findByText('old-row')

    fireEvent.change(screen.getByPlaceholderText('替换筛选'), { target: { value: 'broken' } })
    fireEvent.click(screen.getByRole('button', { name: /查\s*询/ }))

    await screen.findByText('replacement failed')
    expect(screen.getAllByRole('heading', { level: 4, name: '替换查询错误' })).toHaveLength(1)
    expect(screen.queryByText('old-row')).toBeNull()
    expect(requestCalls.at(-1)).toMatchObject({ name: 'broken' })
  })

  it('keeps matching rows under a partial error when a same-scope refresh fails', async () => {
    let requestCount = 0
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '刷新错误',
      tableId: 'recipe-test-list-refresh-error',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => {
        requestCount += 1
        if (requestCount > 1) {
          throw new Error('refresh failed')
        }
        return { data: [{ id: 1, name: 'matching-row' }], current: 1, size: 10, total: 1 }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: () => [],
      buildTableNode: ({ dataSource, reload }) => (
        <div>
          <span>{dataSource[0]?.name}</span>
          <button type="button" onClick={() => void reload()}>
            refresh-probe
          </button>
        </div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)
    await screen.findByText('matching-row')
    fireEvent.click(screen.getByRole('button', { name: 'refresh-probe' }))

    await screen.findByText('refresh failed')
    expect(screen.getByText('matching-row')).toBeTruthy()
  })

  it('does not auto request on filter value change and only queries on submit', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list',
      formRoute: '/test/form',
      initialFilters: {},
      renderBeforeFilter: <div>顶部指标</div>,
      renderBetweenFilterAndContent: <div>业务摘要</div>,
      renderAfterContent: <div>独立结果反馈</div>,
      toFilters: (values) => ({
        name: values.name?.trim() || undefined,
      }),
      buildRequestFilters: ({ filters, current, pageSize }) => ({
        ...filters,
        current,
        size: pageSize,
      }),
      request: async (filters) => {
        requestCalls.push(filters)
        return {
          data: [{ id: 1, name: filters.name ?? 'default' }],
          current: filters.current ?? 1,
          size: filters.size ?? 10,
          total: 1,
        }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [
        {
          type: 'input',
          name: 'name',
          label: '名称',
          inputProps: {
            placeholder: '请输入名称',
          },
        },
      ],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ dataSource }) => (
        <div data-testid="table-node">{dataSource[0]?.name ?? 'empty'}</div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
    })

    const listCard = screen.getByTestId('table-node').closest('.ant-card')
    expect(listCard).toBeTruthy()
    expect(screen.getByPlaceholderText('请输入名称').closest('.ant-card')).toBe(listCard)
    expect(screen.getByText('业务摘要').closest('.ant-card')).toBe(listCard)
    expect(screen.getByText('顶部指标').closest('.ant-card')).toBeNull()
    expect(screen.getByText('独立结果反馈').closest('.ant-card')).toBeNull()

    fireEvent.change(screen.getByPlaceholderText('请输入名称'), {
      target: { value: '  alpha  ' },
    })

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })

    expect(requestCalls).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(requestCalls).toHaveLength(2)
    })

    expect(requestCalls[1]).toEqual({
      name: 'alpha',
      current: 1,
      size: 10,
    })
    await waitFor(
      () => {
        expect(screen.getByTestId('table-node').textContent).toBe('alpha')
      },
      { timeout: 3_000 }
    )
  }, 15_000)

  it('resets to first page when page size changes', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-page-size',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: (values) => ({
        name: values.name?.trim() || undefined,
      }),
      buildRequestFilters: ({ filters, current, pageSize }) => ({
        ...filters,
        current,
        size: pageSize,
      }),
      request: async (filters) => {
        requestCalls.push(filters)
        return {
          data: [{ id: 1, name: 'demo' }],
          current: filters.current ?? 1,
          size: filters.size ?? 10,
          total: 200,
        }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ onPageChange }) => (
        <div>
          <button type="button" onClick={() => onPageChange(3, 10)}>
            goto-page-3
          </button>
          <button type="button" onClick={() => onPageChange(3, 20)}>
            change-size
          </button>
        </div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
    })

    fireEvent.click(screen.getByRole('button', { name: 'goto-page-3' }))

    await waitFor(() => {
      expect(requestCalls).toHaveLength(2)
    })
    expect(requestCalls[1]).toEqual({
      current: 3,
      size: 10,
    })

    fireEvent.click(screen.getByRole('button', { name: 'change-size' }))

    await waitFor(() => {
      expect(requestCalls).toHaveLength(3)
    })
    expect(requestCalls[2]).toEqual({
      current: 1,
      size: 20,
    })
  })

  it('keeps standard page-size options and disables page-size search after pagination is normalized', async () => {
    const latestPaginationRef: { current: TablePaginationConfig | null } = { current: null }

    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-page-size-options',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({
        data: [{ id: 1, name: 'demo' }],
        current: 1,
        size: 10,
        total: 200,
      }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ pagination }) => {
        latestPaginationRef.current = pagination
        return <div>table</div>
      },
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(latestPaginationRef.current).not.toBeNull()
    })

    const latestPagination = latestPaginationRef.current
    expect(latestPagination?.pageSizeOptions).toEqual([10, 20, 50, 100, ALL_DATA_PAGE_SIZE])
    expect(latestPagination?.showSizeChanger).toMatchObject({
      showSearch: false,
      optionLabelProp: 'label',
    })
  })

  it('should enable virtual scroll with fixed height when page size reaches threshold', async () => {
    let latestVirtualScroll: VirtualScrollSnapshot | null = null
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-virtual-scroll',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: (values) => ({
        name: values.name?.trim() || undefined,
      }),
      buildRequestFilters: ({ filters, current, pageSize }) => ({
        ...filters,
        current,
        size: pageSize,
      }),
      request: async (filters) => ({
        data: [{ id: 1, name: 'demo' }],
        current: filters.current ?? 1,
        size: filters.size ?? 10,
        total: 200,
      }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
            width: 180,
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ onPageChange, virtualScroll }) => {
        latestVirtualScroll = virtualScroll
        return (
          <div>
            <button
              type="button"
              onClick={() => onPageChange(2, VIRTUAL_SCROLL_PAGE_SIZE_THRESHOLD)}
            >
              enable-virtual-scroll
            </button>
          </div>
        )
      },
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(latestVirtualScroll).not.toBeNull()
    })

    expect(latestVirtualScroll).toEqual({
      enabled: false,
      scroll: {
        x: 1200,
        y: 700,
      },
    })

    fireEvent.click(screen.getByRole('button', { name: 'enable-virtual-scroll' }))

    await waitFor(() => {
      expect(latestVirtualScroll).toEqual({
        enabled: true,
        scroll: {
          x: 1200,
          y: 700,
        },
      })
    })
  })

<<<<<<< shoppp
  it('omits empty query and summary sections when there are no filter fields', async () => {
||||||| base
  it('does not render the filter card when there are no filter fields', async () => {
=======
  it.each([undefined, null])('omits empty query and summary regions (%s)', async (summary) => {
>>>>>>> template
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试列表',
      tableId: 'recipe-test-list-without-filters',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({
        data: [{ id: 1, name: 'demo' }],
        current: 1,
        size: 10,
        total: 1,
      }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      renderBetweenFilterAndContent: summary,
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name ?? 'empty'}</div>,
    }

    const { container } = renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(screen.getByText('demo')).toBeTruthy()
    })

    expect(screen.queryByRole('button', { name: /查\s*询/ })).toBeNull()
    expect(container.querySelector('.ant-card')).toBeTruthy()
    expect(container.querySelectorAll('.ant-card').length).toBe(1)
<<<<<<< shoppp
    expect(container.querySelector('.ant-card-body')?.children).toHaveLength(1)
||||||| base
=======
    const cardBody = container.querySelector('.ant-card-body')
    expect(cardBody?.children).toHaveLength(1)
    expect(cardBody?.querySelector('form')).toBeNull()
    expect(cardBody?.firstElementChild?.contains(screen.getByText('demo'))).toBe(true)
>>>>>>> template
    expect(screen.getAllByText('测试列表')).toHaveLength(1)
  })

  it('renders create action as solid primary button when configured', async () => {
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-create-action',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({
        data: [{ id: 1, name: 'demo' }],
        current: 1,
        size: 10,
        total: 1,
      }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      createAction: {
        label: '新增数据',
      },
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name ?? 'empty'}</div>,
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(screen.getByText('demo')).toBeTruthy()
    })

    const createButton = screen.getByRole('button', { name: '新增数据' })
    expect(createButton.className).toContain('ant-btn-primary')
    expect(createButton.className).not.toContain('ant-btn-variant-filled')

    const refreshButton = screen.getByRole('button', { name: '刷新' })
<<<<<<< shoppp
    const divider = refreshButton.parentElement?.querySelector('.ant-divider-vertical')
||||||| base
    const divider = document.querySelector('.ant-card-extra .ant-divider-vertical')
=======
    const divider = screen
      .getByRole('button', { name: '刷新' })
      .parentElement?.querySelector('.ant-divider-vertical')
>>>>>>> template
    const createBeforeDivider = Boolean(
      divider && createButton.compareDocumentPosition(divider) & Node.DOCUMENT_POSITION_FOLLOWING
    )
    const dividerBeforeRefresh = Boolean(
      divider && divider.compareDocumentPosition(refreshButton) & Node.DOCUMENT_POSITION_FOLLOWING
    )

    expect(divider).toBeTruthy()
    expect(createBeforeDivider).toBe(true)
    expect(dividerBeforeRefresh).toBe(true)
  })

  it('places search settings before reset and query actions', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-search-settings-order',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: (values) => ({ name: values.name?.trim() || undefined }),
      request: async (filters) => {
        requestCalls.push(filters)
        return { data: [{ id: 1, name: 'demo' }], current: 1, size: 10, total: 1 }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [
        {
          type: 'input',
          name: 'name',
          label: '名称',
        },
      ],
      buildColumns: () => [],
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name}</div>,
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    const searchSettingsButton = await screen.findByRole('button', { name: '搜索设置' })
    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
    })
    const resetButton = screen.getByRole('button', { name: /重\s*置/ })
    const queryButton = screen.getByRole('button', { name: /查\s*询/ })

    expect(
      searchSettingsButton.compareDocumentPosition(resetButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      resetButton.compareDocumentPosition(queryButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    await act(async () => {
      fireEvent.click(searchSettingsButton)
    })
    expect(requestCalls).toHaveLength(1)
  })

  it('shows the divider for a visible toolbar extra and omits it for empty extras', async () => {
    const buildSpec = (
      toolbarExtra: React.ReactNode,
      toolbarExtraVisible: boolean
    ): StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > => ({
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-toolbar-extra',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({ data: [{ id: 1, name: 'demo' }], current: 1, size: 10, total: 1 }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      toolbarExtra,
      toolbarExtraVisible,
      buildColumns: () => [],
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name}</div>,
    })

    const { unmount } = renderWithTheme(
      <StandardListPageRecipe spec={buildSpec(<button type="button">导出</button>, true)} />
    )

    await screen.findByText('demo')

    const exportButton = screen.getByRole('button', { name: '导出' })
    const refreshButton = screen.getByRole('button', { name: '刷新' })
<<<<<<< shoppp
    const divider = refreshButton.parentElement?.querySelector('.ant-divider-vertical')
||||||| base
    const divider = document.querySelector('.ant-card-extra .ant-divider-vertical')
=======
    const divider = screen
      .getByRole('button', { name: '刷新' })
      .parentElement?.querySelector('.ant-divider-vertical')
>>>>>>> template

    expect(divider).toBeTruthy()
    expect(
      exportButton.compareDocumentPosition(divider!) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
    expect(
      divider!.compareDocumentPosition(refreshButton) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()

    unmount()

    const { unmount: unmountEmpty } = renderWithTheme(
      <StandardListPageRecipe spec={buildSpec(false, false)} />
    )

    await screen.findByText('demo')
    expect(
      screen
        .getByRole('button', { name: '刷新' })
        .parentElement?.querySelector('.ant-divider-vertical')
    ).toBeNull()

    unmountEmpty()

    const { unmount: unmountEmptyArray } = renderWithTheme(
      <StandardListPageRecipe spec={buildSpec([false, null], false)} />
    )

    await screen.findByText('demo')
    expect(
      screen
        .getByRole('button', { name: '刷新' })
        .parentElement?.querySelector('.ant-divider-vertical')
    ).toBeNull()

    unmountEmptyArray()

    renderWithTheme(<StandardListPageRecipe spec={buildSpec(<></>, false)} />)

    await screen.findByText('demo')
    expect(
      screen
        .getByRole('button', { name: '刷新' })
        .parentElement?.querySelector('.ant-divider-vertical')
    ).toBeNull()
  })

  it('omits the divider when the configured create action is not permitted', async () => {
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-create-action-permission',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({ data: [{ id: 1, name: 'demo' }], current: 1, size: 10, total: 1 }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      createAction: {
        label: '新增数据',
        permission: 'catalog.write',
      },
      buildColumns: () => [],
      buildTableNode: ({ dataSource }) => <div>{dataSource[0]?.name}</div>,
    }

<<<<<<< shoppp
    renderWithTheme(<StandardListPageRecipe spec={spec} />, ['catalog.read'])
||||||| base
    const { container } = renderWithTheme(<StandardListPageRecipe spec={spec} />, 'viewer')
=======
    renderWithTheme(<StandardListPageRecipe spec={spec} />, 'viewer')
>>>>>>> template

    await screen.findByText('demo')

    expect(screen.queryByRole('button', { name: '新增数据' })).toBeNull()
    expect(
      screen
        .getByRole('button', { name: '刷新' })
        .parentElement?.querySelector('.ant-divider-vertical')
    ).toBeNull()
  })

  it('passes reload helper to custom table nodes', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-table-node-reload',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async (filters) => {
        requestCalls.push(filters)
        return {
          data: [{ id: requestCalls.length, name: `demo-${requestCalls.length}` }],
          current: 1,
          size: 10,
          total: 1,
        }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ dataSource, reload }) => (
        <div>
          <div data-testid="table-node-reload">{dataSource[0]?.name ?? 'empty'}</div>
          <button type="button" onClick={() => void reload()}>
            reload-from-table
          </button>
        </div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
      expect(screen.getByTestId('table-node-reload').textContent).toBe('demo-1')
    })

    fireEvent.click(screen.getByRole('button', { name: 'reload-from-table' }))

    await waitFor(() => {
      expect(requestCalls).toHaveLength(2)
      expect(screen.getByTestId('table-node-reload').textContent).toBe('demo-2')
    })
  })

  it('supports local pagination mode without sending page parameters to request', async () => {
    const requestCalls: RequestFilters[] = []
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      paginationMode: 'local',
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-local-pagination',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: (values) => ({
        name: values.name?.trim() || undefined,
      }),
      buildRequestFilters: ({ filters, current, pageSize }) => ({
        ...filters,
        current,
        size: pageSize,
      }),
      request: async (filters) => {
        requestCalls.push(filters)
        return {
          data: Array.from({ length: 12 }, (_, index) => ({
            id: index + 1,
            name: `item-${index + 1}`,
          })),
          current: 1,
          size: 12,
          total: 12,
        }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ dataSource, onPageChange }) => (
        <div>
          <div data-testid="local-page-items">{dataSource.map((item) => item.name).join(',')}</div>
          <button type="button" onClick={() => onPageChange(2, 10)}>
            goto-local-page-2
          </button>
        </div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
    })

    expect(requestCalls[0]).toEqual({})
    expect(screen.getByTestId('local-page-items').textContent).toContain('item-1')
    expect(screen.getByTestId('local-page-items').textContent).not.toContain('item-11')

    fireEvent.click(screen.getByRole('button', { name: 'goto-local-page-2' }))

    await waitFor(() => {
      expect(screen.getByTestId('local-page-items').textContent).toContain('item-11')
    })
    expect(screen.getByTestId('local-page-items').textContent?.split(',')).toEqual([
      'item-11',
      'item-12',
    ])
    expect(requestCalls).toHaveLength(1)
  })

  it('re-requests local pagination data when submitting unchanged filters', async () => {
    const requestCalls: RequestFilters[] = []
    const stableFilters: RequestFilters = {}
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      paginationMode: 'local',
      pageTitle: '测试列表',
      cardTitle: '测试数据',
      tableId: 'recipe-test-list-local-repeat-submit',
      formRoute: '/test/form',
      initialFilters: stableFilters,
      toFilters: () => stableFilters,
      request: async (filters) => {
        requestCalls.push(filters)
        return {
          data: [{ id: requestCalls.length, name: `demo-${requestCalls.length}` }],
          current: 1,
          size: 10,
          total: 1,
        }
      },
      selectItems: (response) => response?.data ?? [],
      filterFields: [
        {
          type: 'input',
          name: 'name',
          label: '名称',
          inputProps: {
            placeholder: '请输入名称',
          },
        },
      ],
      buildColumns: () =>
        [
          {
            key: 'name',
            title: '名称',
            dataIndex: 'name',
          },
        ] satisfies ColumnsType<{ id: number; name: string }>,
      buildTableNode: ({ dataSource }) => (
        <div data-testid="local-repeat-submit-table">{dataSource[0]?.name ?? 'empty'}</div>
      ),
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
      expect(screen.getByTestId('local-repeat-submit-table').textContent).toBe('demo-1')
    })

    fireEvent.change(screen.getByPlaceholderText('请输入名称'), {
      target: { value: 'ignored' },
    })

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })
    expect(requestCalls).toHaveLength(1)

    fireEvent.click(screen.getByRole('button', { name: /查\s*询/ }))

    await waitFor(() => {
      expect(requestCalls).toHaveLength(2)
      expect(screen.getByTestId('local-repeat-submit-table').textContent).toBe('demo-2')
    })
    expect(requestCalls).toEqual([stableFilters, stableFilters])
  })

  it('does not re-request when only selection-related spec state changes', async () => {
    const requestCalls: RequestFilters[] = []

    const SelectionProbe = () => {
      const [selectedCount, setSelectedCount] = React.useState(0)
      const buildRequestFilters = React.useCallback(
        ({
          filters,
          current,
          pageSize,
        }: {
          filters: RequestFilters
          current: number
          pageSize: number
        }) => ({
          ...filters,
          current,
          size: pageSize,
        }),
        []
      )
      const request = React.useCallback(async (filters: RequestFilters) => {
        requestCalls.push(filters)
        return {
          data: [{ id: 1, name: 'demo' }],
          current: filters.current ?? 1,
          size: filters.size ?? 10,
          total: 1,
        }
      }, [])

      const spec: StandardListPageSpec<
        FilterValues,
        RequestFilters,
        Response,
        { id: number; name: string },
        Error
      > = {
        pageTitle: '测试列表',
        cardTitle: '测试数据',
        tableId: 'recipe-test-list-selection',
        formRoute: '/test/form',
        initialFilters: {},
        toFilters: (values) => ({
          name: values.name?.trim() || undefined,
        }),
        buildRequestFilters,
        request,
        selectItems: (response) => response?.data ?? [],
        filterFields: [],
        buildColumns: () =>
          [
            {
              key: 'name',
              title: '名称',
              dataIndex: 'name',
            },
          ] satisfies ColumnsType<{ id: number; name: string }>,
        buildTableNode: ({ dataSource }) => (
          <div>
            <div>{dataSource[0]?.name ?? 'empty'}</div>
            <button type="button" onClick={() => setSelectedCount(1)}>
              select-row
            </button>
          </div>
        ),
      }

      return (
        <StandardListPageRecipe
          spec={spec}
          cardTitleOverride={selectedCount > 0 ? <span>已选 {selectedCount} 项</span> : undefined}
        />
      )
    }

    renderWithTheme(<SelectionProbe />)

    await waitFor(() => {
      expect(requestCalls).toHaveLength(1)
    })

    fireEvent.click(screen.getByRole('button', { name: 'select-row' }))

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 30))
    })

    expect(requestCalls).toHaveLength(1)
    expect(screen.getAllByText('已选 1 项')).toHaveLength(1)
  })

  it('rebuilds action layout, row budget, column width, and scroll together when density crosses the threshold', async () => {
    const snapshots: Array<{
      size: 'large' | 'middle' | 'small'
      mode: 'single' | 'wrapped'
      maxRowContentWidth: number
      actionWidth: number
      tableScrollX: number
    }> = []
    const widths = { first: 120, second: 112 } as const
    const combinations = [[widths.first, widths.second]] as const
    const spec: StandardListPageSpec<
      FilterValues,
      RequestFilters,
      Response,
      { id: number; name: string },
      Error
    > = {
      pageTitle: '密度测试',
      tableId: 'density-action-layout',
      formRoute: '/test/form',
      initialFilters: {},
      toFilters: () => ({}),
      request: async () => ({ data: [{ id: 1, name: 'demo' }], current: 1, size: 10, total: 1 }),
      selectItems: (response) => response?.data ?? [],
      filterFields: [],
      densityItems: [
        { key: 'large', label: '宽松' },
        { key: 'middle', label: '默认' },
      ],
      buildColumns: ({ resolveActionColumnLayout }) => {
        const actionLayout = resolveActionColumnLayout(combinations)

        return [
          { key: 'name', title: '名称', dataIndex: 'name', width: 1100 },
          {
            key: 'action',
            title: '操作',
            width: actionLayout.columnWidth,
            render: () => (
              <ListRowActions
                actions={[
                  { key: 'first', label: '第一项', contentWidth: widths.first },
                  { key: 'second', label: '第二项', contentWidth: widths.second },
                ]}
                layoutMode={actionLayout.mode}
                maxRowContentWidth={actionLayout.maxRowContentWidth}
              />
            ),
          },
        ] satisfies ColumnsType<{ id: number; name: string }>
      },
      buildTableNode: ({ columns, tableSize, virtualScroll }) => {
        const actionColumn = columns.find((column) => column.key === 'action') as {
          width?: number
          render?: (
            _: unknown,
            record: { id: number; name: string },
            index: number
          ) => React.ReactNode
        }
        const actionWidth = Number(actionColumn.width)
        const actionNode = actionColumn.render?.(undefined, { id: 1, name: 'demo' }, 0)
        const rowActions = actionNode as React.ReactElement<{
          layoutMode: 'single' | 'wrapped'
          maxRowContentWidth: number
        }>
        snapshots.push({
          size: tableSize,
          mode: rowActions.props.layoutMode,
          maxRowContentWidth: rowActions.props.maxRowContentWidth,
          actionWidth,
          tableScrollX: virtualScroll.scroll.x,
        })

        return (
          <div>
            <output data-testid="density-snapshot">
              {`${tableSize}:${rowActions.props.layoutMode}:${rowActions.props.maxRowContentWidth}:${actionWidth}:${virtualScroll.scroll.x}`}
            </output>
            <div data-testid="density-actions">{actionNode}</div>
          </div>
        )
      },
    }

    renderWithTheme(<StandardListPageRecipe spec={spec} />)

    await waitFor(() => {
      expect(screen.getByTestId('density-snapshot').textContent).toBe('middle:single:249:265:1365')
    })
    expect(
      screen.getByTestId('density-actions').querySelectorAll('[data-list-row-actions-row]').length
    ).toBe(1)

    fireEvent.click(screen.getByRole('button', { name: '密度' }))
    fireEvent.click(await screen.findByText('宽松'))

    await waitFor(() => {
      expect(screen.getByTestId('density-snapshot').textContent).toBe('large:wrapped:120:152:1252')
    })
    expect(
      screen.getByTestId('density-actions').querySelectorAll('[data-list-row-actions-row]').length
    ).toBe(2)
    expect(snapshots.at(-1)).toEqual({
      size: 'large',
      mode: 'wrapped',
      maxRowContentWidth: 120,
      actionWidth: 152,
      tableScrollX: 1252,
    })
  })
})
