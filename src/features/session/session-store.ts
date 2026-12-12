import { mobileBootstrapSchema } from '../../shared/api/contracts'
import type { DraftSaveInput, MobileBootstrapV1 } from '../../shared/api/contracts'
import { GatewayError } from '../../shared/api/errors'
import type { BlockedReason } from '../../shared/api/errors'
import type { LoginCredentials, MobileGateway } from '../../shared/api/gateway'

export type SessionSnapshot = {
  generation: number
  context: MobileBootstrapV1 | null
  status: 'checking' | 'ready' | 'unavailable' | 'reauthenticating' | 'blocked'
  blockedReason: BlockedReason | null
  hasBoundAccount: boolean
}

export function sessionBlockedReason(error: unknown): BlockedReason | null {
  if (!(error instanceof GatewayError)) return null
  switch (error.code) {
    case 'NotLoggedIn':
    case 'AccountChanged':
    case 'AccountInactive':
    case 'AccessRevoked':
    case 'WarehouseScopeDenied':
    case 'ContractMismatch':
    case 'AntiforgeryRejected':
      return error.code
    default:
      return null
  }
}

export function createSessionStore(gateway: MobileGateway, discardCache: () => void) {
  let current: SessionSnapshot = {
    generation: 0, context: null, status: 'checking', blockedReason: null, hasBoundAccount: false,
  }
  let previousAccount: string | undefined
  let request: { controller: AbortController; promise: Promise<void>; signingIn: boolean; preflight: boolean } | undefined
  let verifiedAt = 0
  const listeners = new Set<() => void>()

  function publish(next: SessionSnapshot) {
    current = next
    listeners.forEach(listener => listener())
  }

  function cancel() {
    request?.controller.abort()
    request = undefined
  }

  function isolate(status: SessionSnapshot['status'], blockedReason: BlockedReason | null = null) {
    discardCache()
    publish({
      context: null, status, blockedReason, generation: current.generation + 1,
      hasBoundAccount: Boolean(previousAccount),
    })
  }

  function block(reason: BlockedReason) {
    cancel()
    isolate('blocked', reason)
  }

  function check({ reauthenticate = false, allowAccountChange = false, supersede = false, preflight = false } = {}, login?: LoginCredentials) {
    if (request && (request.signingIn || (!allowAccountChange && !supersede && (!request.preflight || preflight)))) {
      return request.promise
    }
    cancel()
    const controller = new AbortController()
    const { signal } = controller
    const expectedAccount = allowAccountChange ? undefined : previousAccount
    const before = current
    const generation = before.generation + 1
    const beforeLogin = current.blockedReason
    const promise = Promise.resolve().then(async () => {
      if (signal.aborted) return
      if (login && expectedAccount && gateway.reauthenticate) {
        try {
          await gateway.reauthenticate(login, expectedAccount, signal)
        } catch (error) {
          if (signal.aborted) return
          publish({
            context: null, generation, status: 'blocked',
            blockedReason: beforeLogin, hasBoundAccount: true,
          })
          throw error
        }
        if (signal.aborted) return
        if (request?.controller === controller) request.signingIn = false
        if (typeof BroadcastChannel !== 'undefined') {
          const channel = new BroadcastChannel('MyWHMS.Session')
          channel.postMessage('changed')
          channel.close()
        }
      }
      if (signal.aborted) return
      try {
        const raw = await gateway.bootstrap(signal, expectedAccount)
        if (signal.aborted) return
        const parsed = mobileBootstrapSchema.safeParse(raw)
        if (!parsed.success) throw new GatewayError('ContractMismatch')
        const context = parsed.data
        if (expectedAccount && context.UserId !== expectedAccount) throw new GatewayError('AccountChanged')
        previousAccount = context.UserId
        if (!context.Capabilities.CanReadSalesDrafts) throw new GatewayError('AccessRevoked')
        verifiedAt = Date.now()
        const sameContext = preflight && before.context && authorizationKey(before.context) === authorizationKey(context)
        if (preflight && !sameContext) isolate('checking')
        publish({ context, generation: sameContext ? before.generation : generation,
          status: 'ready', blockedReason: null, hasBoundAccount: true })
      } catch (error) {
        if (signal.aborted) return
        const blockedReason = sessionBlockedReason(error)
        if (preflight) discardCache()
        publish({
          context: null, generation, status: blockedReason ? 'blocked' : 'unavailable', blockedReason,
          hasBoundAccount: Boolean(previousAccount),
        })
      }
    }).finally(() => {
      if (request?.controller === controller) request = undefined
    })
    request = { controller, promise, signingIn: Boolean(login), preflight }
    if (!preflight) isolate(reauthenticate || login ? 'reauthenticating' : 'checking')
    return promise
  }

  function ensureMutationContext(userId: string, generation: number) {
    const { context, blockedReason, status } = current
    if (!context || status !== 'ready') throw new GatewayError(blockedReason ?? 'BackendContractUnavailable')
    if (context.UserId !== userId || current.generation !== generation || request) throw new GatewayError('AccountChanged')
    if (gateway.mode === 'live' && context.ExpiresUtc && Date.parse(context.ExpiresUtc) <= Date.now()) {
      block('NotLoggedIn')
      throw new GatewayError('NotLoggedIn')
    }
    return context
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    getSnapshot: () => current,
    isCurrentGeneration: (sent: number) => current.status === 'ready' && current.generation === sent,
    block,
    refresh: (options?: { reauthenticate?: boolean; allowAccountChange?: boolean; supersede?: boolean }) => check(options),
    reauthenticate: (credentials: LoginCredentials) => check({}, credentials),
    suspend() {
      if (current.status === 'ready') {
        cancel()
        isolate('checking')
      }
    },
    cancel,
    onReadFailure(error: unknown) {
      if (gateway.mode !== 'live') return
      const reason = sessionBlockedReason(error)
      if (reason) block(reason)
    },
    async preflightSave() {
      if (gateway.mode !== 'live') return
      if (request) return request.promise
      if (current.status !== 'ready') return
      const expires = current.context?.ExpiresUtc
      if (Date.now() - verifiedAt >= 60_000 || (expires && Date.parse(expires) <= Date.now())) {
        return check({ preflight: true })
      }
    },
    ensureMutationContext,
    ensureCanSave(input: DraftSaveInput, userId: string, generation: number) {
      const context = ensureMutationContext(userId, generation)
      if (!context.Capabilities[input.Id ? 'CanUpdateSalesDraft' : 'CanCreateSalesDraft'] ||
          (gateway.mode === 'live' && !context.Permissions.includes('MasterData:Read'))) {
        throw new GatewayError('AccessRevoked')
      }
      if (!context.Warehouses.some(warehouse => warehouse.Id === input.WarehouseId)) {
        throw new GatewayError('WarehouseScopeDenied')
      }
      return context
    },
  }
}

function authorizationKey(context: MobileBootstrapV1) {
  return JSON.stringify({
    ...context,
    IssuedUtc: null,
    ExpiresUtc: null,
    Permissions: [...context.Permissions].sort(),
    Warehouses: [...context.Warehouses].sort((a, b) => a.Id - b.Id),
  })
}

export type SessionStore = ReturnType<typeof createSessionStore>

export async function guardedRead<T>(
  session: SessionStore, generation: number, read: (context: MobileBootstrapV1) => Promise<T>,
) {
  const { context } = session.getSnapshot()
  if (!context || !session.isCurrentGeneration(generation)) throw new GatewayError('AccountChanged')
  try {
    const result = await read(context)
    if (!session.isCurrentGeneration(generation)) throw new GatewayError('AccountChanged')
    return result
  } catch (error) {
    if (session.isCurrentGeneration(generation)) session.onReadFailure(error)
    throw error
  }
}
