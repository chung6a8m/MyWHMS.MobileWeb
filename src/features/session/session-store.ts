import { mobileBootstrapSchema } from '../../shared/api/contracts'
import type { DraftSaveInput, MobileBootstrapV1 } from '../../shared/api/contracts'
import { GatewayError } from '../../shared/api/errors'
import type { BlockedReason } from '../../shared/api/errors'
import type { MobileGateway } from '../../shared/api/gateway'

export type SessionSnapshot = {
  generation: number
  context: MobileBootstrapV1 | null
  status: 'checking' | 'ready' | 'unavailable' | 'reauthenticating' | 'blocked'
  blockedReason: BlockedReason | null
}

function reasonFor(error: unknown): BlockedReason | null {
  if (!(error instanceof GatewayError)) return null
  switch (error.code) {
    case 'NotLoggedIn':
    case 'AccountChanged':
    case 'AccountInactive':
    case 'AccessRevoked':
    case 'WarehouseScopeDenied':
    case 'ContractMismatch':
      return error.code
    default:
      return null
  }
}

export function createSessionStore(gateway: MobileGateway, discardCache: () => void) {
  let current: SessionSnapshot = { generation: 0, context: null, status: 'checking', blockedReason: null }
  let previousAccount: string | undefined
  let request: AbortController | undefined
  const listeners = new Set<() => void>()

  function publish(next: SessionSnapshot) {
    current = next
    listeners.forEach(listener => listener())
  }

  function block(reason: BlockedReason) {
    request?.abort()
    discardCache()
    publish({ context: null, status: 'blocked', blockedReason: reason, generation: current.generation + 1 })
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot: () => current,
    isCurrentGeneration: (sent: number) => current.status === 'ready' && current.generation === sent,
    block,
    async refresh({ reauthenticate = false, allowAccountChange = false } = {}) {
      request?.abort()
      const controller = new AbortController()
      request = controller
      const generation = current.generation + 1
      discardCache()
      publish({ context: null, status: reauthenticate ? 'reauthenticating' : 'checking', blockedReason: null, generation })
      try {
        const raw = await gateway.bootstrap(controller.signal)
        if (controller.signal.aborted) return
        const parsed = mobileBootstrapSchema.safeParse(raw)
        if (!parsed.success) throw new GatewayError('ContractMismatch')
        const context = parsed.data
        if (!allowAccountChange && previousAccount && context.UserId !== previousAccount) {
          throw new GatewayError('AccountChanged')
        }
        if (!context.Capabilities.CanReadSalesDrafts) throw new GatewayError('AccessRevoked')
        previousAccount = context.UserId
        publish({ context, generation, status: 'ready', blockedReason: null })
      } catch (error) {
        if (controller.signal.aborted) return
        const blockedReason = reasonFor(error)
        publish({ context: null, generation, status: blockedReason ? 'blocked' : 'unavailable', blockedReason })
      }
    },
    cancel: () => request?.abort(),
    ensureCanSave(input: DraftSaveInput) {
      const { context, blockedReason } = current
      if (!context) throw new GatewayError(blockedReason ?? 'BackendContractUnavailable')
      if (!context.Capabilities[input.Id ? 'CanUpdateSalesDraft' : 'CanCreateSalesDraft']) {
        throw new GatewayError('AccessRevoked')
      }
      if (!context.Warehouses.some(warehouse => warehouse.Id === input.WarehouseId)) {
        throw new GatewayError('WarehouseScopeDenied')
      }
    },
  }
}

export type SessionStore = ReturnType<typeof createSessionStore>

export async function guardedRead<T>(session: SessionStore, generation: number, read: () => Promise<T>) {
  if (!session.isCurrentGeneration(generation)) throw new GatewayError('AccountChanged')
  const result = await read()
  if (!session.isCurrentGeneration(generation)) throw new GatewayError('AccountChanged')
  return result
}
