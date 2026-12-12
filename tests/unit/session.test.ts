import { expect, it, vi } from 'vitest'
import { createSessionStore, guardedRead } from '../../src/features/session/session-store'
import { createMockGateway } from '../../src/mocks/gateway'
import { createDraftMemory } from '../../src/features/sales/draft-state'
import { blankDraft } from '../../src/features/sales/draft-form'

it('rejects an obsolete response and quarantines input by account, draft and permission', async () => {
  const { gateway, scenario } = createMockGateway(0)
  const discardCache = vi.fn()
  const session = createSessionStore(gateway, discardCache)
  const memory = createDraftMemory()
  await session.refresh()
  const snapshot = session.getSnapshot()
  const draft = { ...blankDraft(), customer: { Id: 1, Name: 'A input' } }
  memory.write('demo-a', 'new', { form: draft, revision: undefined, highestLineId: null })
  let release!: (value: string) => void
  const response = guardedRead(session, snapshot.generation, () => new Promise<string>(resolve => { release = resolve }))
  scenario.switchAccount()
  await session.refresh({ allowAccountChange: true })
  release('A response')
  await expect(response).rejects.toMatchObject({ code: 'AccountChanged' })
  expect(discardCache).toHaveBeenCalled()
  expect(session.getSnapshot().context?.UserId).toBe('demo-b')
  expect(memory.read('demo-b', 'new')).toBeUndefined()
  expect(session.getSnapshot().context?.Capabilities.CanCreateSalesDraft).toBe(false)
  scenario.switchAccount()
  await session.refresh({ allowAccountChange: true })
  expect(memory.read('demo-a', 'new')?.form).toEqual(draft)
  scenario.setContext('expired')
  await session.refresh()
  expect(session.getSnapshot()).toMatchObject({ status: 'blocked', blockedReason: 'NotLoggedIn', context: null })
  scenario.setContext('inactive')
  await session.refresh({ reauthenticate: true })
  expect(session.getSnapshot()).toMatchObject({ status: 'blocked', blockedReason: 'AccountInactive' })
  scenario.setContext('forbidden')
  await session.refresh({ reauthenticate: true })
  expect(session.getSnapshot()).toMatchObject({ status: 'blocked', blockedReason: 'AccessRevoked' })
  scenario.setContext('mismatch')
  await session.refresh()
  expect(session.getSnapshot()).toMatchObject({ status: 'blocked', blockedReason: 'ContractMismatch' })
  scenario.setContext('ready')
  await session.refresh()
  expect(session.getSnapshot()).toMatchObject({ status: 'ready', blockedReason: null })
  expect(memory.read('demo-a', 'new')?.form).toEqual(draft)
})
