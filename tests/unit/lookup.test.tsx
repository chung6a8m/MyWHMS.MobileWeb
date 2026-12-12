import type { ReactNode } from 'react'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClientProvider } from '@tanstack/react-query'
import { expect, it, vi } from 'vitest'
import { GatewayContext } from '../../src/app/gateway-context'
import { createMobileQueryClient } from '../../src/app/query-client'
import { LookupPicker } from '../../src/features/lookups/LookupPicker'
import { createDraftMemory } from '../../src/features/sales/draft-state'
import { createSessionStore } from '../../src/features/session/session-store'
import { createMockGateway } from '../../src/mocks/gateway'
import type { CustomerOption, Page, Search } from '../../src/shared/api/contracts'
import { GatewayError } from '../../src/shared/api/errors'

it('cancels an obsolete lookup, displays the current result and reports a read error', async () => {
  const { gateway } = createMockGateway(0)
  const client = createMobileQueryClient()
  const session = createSessionStore(gateway, () => client.clear())
  await session.refresh()
  const memory = createDraftMemory()
  const onSelect = vi.fn()
  let aborted = false
  let finishOldQuery: ((value: Page<CustomerOption>) => void) | undefined
  const lookup = vi.fn(({ text }: Search, signal: AbortSignal) => {
    if (!text) {
      signal.addEventListener('abort', () => { aborted = true })
      return new Promise<Page<CustomerOption>>(resolve => { finishOldQuery = resolve })
    }
    if (text === 'x') return Promise.reject(new GatewayError('NotFound'))
    return Promise.resolve({ items: [{ Id: 2, Name: 'Kết quả mới' }], take: 6, skip: 0, total: 1 })
  })
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>
      <GatewayContext.Provider value={{ gateway, session, memory }}>{children}</GatewayContext.Provider>
    </QueryClientProvider>
  }
  render(<LookupPicker kind="customer" warehouseId={1} search={lookup} onSelect={onSelect} />, { wrapper: Wrapper })
  expect((await screen.findByRole('status')).textContent).toContain('Đang tải')
  const user = userEvent.setup()
  const input = screen.getByRole('searchbox')
  await user.type(input, 'm')
  expect(await screen.findByRole('button', { name: 'Kết quả mới' })).toBeTruthy()
  finishOldQuery?.({ items: [{ Id: 1, Name: 'Kết quả cũ' }], take: 6, skip: 0, total: 1 })
  expect(aborted).toBe(true)
  expect(screen.queryByText('Kết quả cũ')).toBeNull()
  await user.click(screen.getByRole('button', { name: 'Kết quả mới' }))
  expect(onSelect).toHaveBeenCalledWith({ Id: 2, Name: 'Kết quả mới' })
  await user.clear(input)
  await user.type(input, 'x')
  expect((await screen.findByRole('alert')).textContent).toContain('Không tìm thấy')
})

it('hides cached choices after a failed refetch and restores selection on retry', async () => {
  const { gateway } = createMockGateway(0)
  const client = createMobileQueryClient()
  const session = createSessionStore(gateway, () => client.clear())
  await session.refresh()
  const memory = createDraftMemory()
  const item = { Id: 2, Name: 'Khách thử' }
  const found: Page<CustomerOption> = { items: [item], take: 6, skip: 0, total: 1 }
  const search = vi.fn<() => Promise<Page<CustomerOption>>>().mockResolvedValue(found)
  const onSelect = vi.fn()
  render(<QueryClientProvider client={client}>
    <GatewayContext.Provider value={{ gateway, session, memory }}>
      <LookupPicker kind="customer" warehouseId={1} search={search} onSelect={onSelect} />
    </GatewayContext.Provider>
  </QueryClientProvider>)
  expect(await screen.findByRole('button', { name: item.Name })).toBeTruthy()
  search.mockRejectedValue(new GatewayError('ReadUnavailable'))
  await act(() => client.invalidateQueries({ queryKey: ['mobile'] }))
  expect((await screen.findByRole('alert')).textContent).toContain('Không tải được dữ liệu')
  expect(screen.queryByRole('button', { name: item.Name })).toBeNull()
  expect(onSelect).not.toHaveBeenCalled()
  search.mockResolvedValue(found)
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Thử lại' }))
  await user.click(await screen.findByRole('button', { name: item.Name }))
  expect(onSelect).toHaveBeenCalledWith(item)
  expect(screen.queryByRole('alert')).toBeNull()
})
