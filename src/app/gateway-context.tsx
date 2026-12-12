import { createContext, useContext, useSyncExternalStore } from 'react'
import type { MockScenario } from '../mocks/gateway'
import type { MobileGateway } from '../shared/api/gateway'
import type { SessionStore } from '../features/session/session-store'
import type { DraftMemory } from '../features/sales/draft-state'

export const GatewayContext = createContext<{
  gateway: MobileGateway
  session: SessionStore
  memory: DraftMemory
  scenario?: MockScenario
} | null>(null)

export function useMobile() {
  const mobile = useContext(GatewayContext)
  if (!mobile) throw new Error('Gateway provider missing')
  return mobile
}

export function useSession() {
  const { session } = useMobile()
  return useSyncExternalStore(session.subscribe, session.getSnapshot)
}

export function useQueryScope(warehouseId?: number | null) {
  const { context, generation } = useSession()
  return ['mobile', context?.UserId, context?.ApiContractVersion, generation,
    warehouseId ?? context?.Warehouses.map(warehouse => warehouse.Id)] as const
}
