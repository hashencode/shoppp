import React, { useCallback, useState } from 'react'
import { cleanup, render, waitFor } from '@testing-library/react'
import { page } from '@rstest/browser'
import { afterEach, describe, expect, it } from '@rstest/core'
import { useListRefreshChannel } from './use-list-refresh-channel'

void React
afterEach(cleanup)

const channelName = 'form-regression-browser-refresh'
const eventType = 'saved'
type Query = { name: string; current: number; size: number }

const Subscriber = ({ id, query }: { id: string; query: Query }) => {
  const [requests, setRequests] = useState<Query[]>([])
  const onRefresh = useCallback(() => setRequests((previous) => [...previous, query]), [query])
  useListRefreshChannel({ channelName, eventType, onRefresh })
  return <output data-testid={id}>{JSON.stringify(requests)}</output>
}

const Harness = () => {
  const [query, setQuery] = useState<Query>({ name: '已查询筛选', current: 3, size: 20 })
  const [subscribed, setSubscribed] = useState(true)
  const { publishRefresh } = useListRefreshChannel({ channelName, eventType })
  return (
    <>
      <button onClick={() => publishRefresh()}>发布保存通知</button>
      <button onClick={() => setQuery({ name: '另一查询', current: 2, size: 50 })}>
        更新已提交查询
      </button>
      <button onClick={() => setSubscribed(false)}>卸载列表订阅</button>
      {subscribed ? <Subscriber id="primary-list" query={query} /> : null}
      <Subscriber id="other-list" query={{ name: '另一个列表', current: 4, size: 10 }} />
    </>
  )
}

const requests = (id: string) =>
  JSON.parse(document.querySelector(`[data-testid="${id}"]`)?.textContent ?? '[]') as Query[]

describe('Native BroadcastChannel refresh delivery', () => {
  it('delivers one save event once to each subscriber using its latest submitted query', async () => {
    render(<Harness />)
    await page.getByRole('button', { name: '发布保存通知' }).click()
    await waitFor(() =>
      expect(requests('primary-list')).toEqual([{ name: '已查询筛选', current: 3, size: 20 }])
    )
    expect(requests('other-list')).toEqual([{ name: '另一个列表', current: 4, size: 10 }])
    await page.getByRole('button', { name: '更新已提交查询' }).click()
    await page.getByRole('button', { name: '发布保存通知' }).click()
    await waitFor(() =>
      expect(requests('primary-list')).toEqual([
        { name: '已查询筛选', current: 3, size: 20 },
        { name: '另一查询', current: 2, size: 50 },
      ])
    )
    expect(requests('other-list')).toHaveLength(2)
  })

  it('ignores unrelated events and continues refreshing remaining subscribers after one list unmounts', async () => {
    render(<Harness />)
    const unrelated = new BroadcastChannel(channelName)
    unrelated.postMessage({ type: 'unrelated' })
    unrelated.close()
    await page.getByRole('button', { name: '卸载列表订阅' }).click()
    await page.getByRole('button', { name: '发布保存通知' }).click()
    await waitFor(() =>
      expect(requests('other-list')).toEqual([{ name: '另一个列表', current: 4, size: 10 }])
    )
    expect(document.querySelector('[data-testid="primary-list"]')).toBeNull()
  })
})
