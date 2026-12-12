import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { useMobile, useSession } from '../../app/gateway-context'
import { useMessages } from '../../shared/i18n/messages'

export function useDraftStorageStatus(userId: string, draftId: string) {
  const { memory } = useMobile()
  return useSyncExternalStore(memory.subscribe, () => memory.storageStatus(userId, draftId))
}

export function DraftStorageGate({ draftId, warehouseId, allowed, children }: {
  draftId: string
  warehouseId?: number
  allowed: boolean
  children: ReactNode
}) {
  const { memory, session } = useMobile()
  const { context, generation } = useSession()
  const t = useMessages()
  const [checked, setChecked] = useState(false)
  const hasWarehouse = warehouseId === undefined ? Boolean(context?.Warehouses.length)
    : context?.Warehouses.some(warehouse => warehouse.Id === warehouseId)
  const eligible = Boolean(memory.durable && allowed && hasWarehouse)
  const status = useDraftStorageStatus(context?.UserId ?? '', draftId)

  useEffect(() => {
    const verified = session.getSnapshot().context
    if (!eligible || !verified) return
    let active = true
    const current = () => active && session.isCurrentGeneration(generation)
    const permits = (warehouse: number | null | undefined) => warehouse == null ||
      verified.Warehouses.some(item => item.Id === warehouse)
    void memory.restore(verified.UserId, draftId, record =>
      permits(record.snapshot?.form.warehouseId) && permits(record.unconfirmed?.warehouseId), current)
      .then(() => { if (current()) setChecked(true) })
    return () => { active = false }
  }, [draftId, eligible, generation, memory, session])

  if (eligible && (!checked || status === 'loading')) return <p role="status">{t.loading}</p>
  if (memory.durable && allowed && (!hasWarehouse || status === 'denied')) return <section className="state-card">
    <Link className="back-link" to="/sales/orders">{t.back}</Link>
    <p role="alert">{t.scope}</p>
  </section>
  return children
}
