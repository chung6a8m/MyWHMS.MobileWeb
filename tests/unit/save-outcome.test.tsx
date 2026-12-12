import { act, renderHook } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { GatewayContext } from '../../src/app/gateway-context'
import { createMobileQueryClient } from '../../src/app/query-client'
import { createDraftMemory } from '../../src/features/sales/draft-state'
import { useSaveDraft } from '../../src/features/sales/use-save-draft'
import { createSessionStore } from '../../src/features/session/session-store'
import { createMockGateway } from '../../src/mocks/gateway'
import type { DraftSaveInput, SaveAck } from '../../src/shared/api/contracts'
import { GatewayError } from '../../src/shared/api/errors'

const input: DraftSaveInput = {
  WarehouseId: 1, CustomerId: 1, OrderDate: '2026-12-12', TaxId: null,
  Lines: [{ LineId: '1', ProductId: 1, UnitMeasureId: 1, Quantity: '0.125', UnitPrice: '0' }],
}

async function setup() {
  const { gateway, scenario } = createMockGateway(0)
  const client = createMobileQueryClient()
  const session = createSessionStore(gateway, () => client.clear())
  const memory = createDraftMemory()
  await session.refresh()
  const onSaved = vi.fn()
  const save = vi.spyOn(gateway, 'saveDraft')
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <GatewayContext.Provider value={{ gateway, session, memory }}>{children}</GatewayContext.Provider>
    </QueryClientProvider>
  )
  const hook = renderHook(() => useSaveDraft('demo-a', 'new', onSaved), { wrapper })
  return { ...hook, save, session, scenario, onSaved, memory }
}

afterEach(() => vi.restoreAllMocks())

it('dispatches only once and ignores an acknowledgement from the previous generation', async () => {
  const { result, save, session, scenario, onSaved, memory } = await setup()
  let release!: (ack: SaveAck) => void
  save.mockImplementation(() => new Promise(resolve => { release = resolve }))
  let outcome!: Promise<void>
  await act(async () => {
    outcome = result.current.save(input)
    await result.current.save(input)
  })
  expect(result.current.state.status).toBe('saving')
  expect(save).toHaveBeenCalledTimes(1)
  await act(async () => {
    scenario.switchAccount()
    await session.refresh({ allowAccountChange: true })
    release({ Id: '9007199254740993', Revision: '1', State: 1 })
    await outcome
  })
  expect(onSaved).not.toHaveBeenCalled()
  expect(memory.hasUnconfirmedSave('demo-a', 'new')).toBe(true)
  expect(memory.hasUnconfirmedSave('demo-b', 'new')).toBe(false)
})

it('refuses known offline before dispatch and sends nothing on reconnect', async () => {
  const { result, save } = await setup()
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
  await act(() => result.current.save(input))
  expect(result.current.state).toMatchObject({ status: 'rejected', code: 'Offline' })
  online.mockReturnValue(true)
  window.dispatchEvent(new Event('online'))
  await act(async () => {})
  expect(save).not.toHaveBeenCalled()
})

it.each(['html', 'malformed', 'lost'] as const)('locks resubmission after %s acknowledgement', async mode => {
  const { result, save, onSaved, scenario } = await setup()
  if (mode === 'lost') scenario.setSave('unknown')
  else {
    const raw = mode === 'html' ? '<html>login</html>' : { Id: '1', State: 1 }
    save.mockResolvedValue(raw as unknown as SaveAck)
  }
  await act(() => result.current.save(input))
  expect(result.current.state.status).toBe('outcomeUnknown')
  await act(() => result.current.save(input))
  expect(save).toHaveBeenCalledTimes(1)
  expect(onSaved).not.toHaveBeenCalled()
})

it('keeps a conflicting revision rejected instead of overwriting with a new revision', async () => {
  const { result, save, onSaved } = await setup()
  save.mockRejectedValue(new GatewayError('SalesOrderRevisionConflict'))
  await act(() => result.current.save(input))
  expect(result.current.state).toEqual({ status: 'rejected', code: 'SalesOrderRevisionConflict' })
  expect(save).toHaveBeenCalledWith(input)
  expect(onSaved).not.toHaveBeenCalled()
})
