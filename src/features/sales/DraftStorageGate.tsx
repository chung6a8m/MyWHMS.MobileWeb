import { useEffect, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Button } from 'antd-mobile'
import { useQueryClient } from '@tanstack/react-query'
import { Link, useBlocker, useNavigate } from '@tanstack/react-router'
import { useMobile, useSession } from '../../app/gateway-context'
import { useMessages } from '../../shared/i18n/messages'
import type { PendingCompletion } from './draft-state'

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
  const userId = context?.UserId ?? ''
  const status = useDraftStorageStatus(userId, draftId)
  const completion = useSyncExternalStore(memory.subscribe, () => memory.pendingCompletion(userId, draftId))
  const keepInput = useSyncExternalStore(memory.subscribe, () => memory.hasLocalOnlyInput(userId, draftId))

  useEffect(() => {
    const verified = session.getSnapshot().context
    if (!eligible || !verified) return
    let active = true
    const current = () => active && session.isCurrentGeneration(generation)
    const permits = (warehouse: number | null | undefined) => warehouse == null ||
      verified.Warehouses.some(item => item.Id === warehouse)
    void memory.restore(verified.UserId, draftId, permits, current)
      .then(() => { if (current()) setChecked(true) })
    return () => { active = false }
  }, [draftId, eligible, generation, memory, session])

  if (eligible && (!checked || status === 'loading')) return <p role="status">{t.loading}</p>
  if (memory.durable && allowed && (!hasWarehouse || status === 'denied')) return <section className="state-card">
    <Link className="back-link" to="/sales/orders">{t.back}</Link>
    <p role="alert">{t.scope}</p>
  </section>
  const showCompletion = eligible && completion
  return <>
    {showCompletion && <DraftCompletionNotice userId={userId} draftId={draftId}
      completion={showCompletion} keepInput={keepInput} />}
    {(!showCompletion || keepInput) && children}
  </>
}

function DraftCompletionNotice({ userId, draftId, completion, keepInput }: {
  userId: string; draftId: string; completion: PendingCompletion; keepInput: boolean
}) {
  const { memory, session } = useMobile()
  const { generation } = useSession()
  const t = useMessages()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [working, setWorking] = useState(false)
  const ack = typeof completion.resolution === 'string' ? undefined : completion.resolution
  const receiptInTab = !completion.retainedReceipt

  useBlocker({ enableBeforeUnload: receiptInTab, shouldBlockFn: () => false })

  async function retry() {
    if (working || !session.isCurrentGeneration(generation)) return
    setWorking(true)
    try {
      if (ack) void queryClient.invalidateQueries({ queryKey: ['mobile'] })
      const completed = await memory.retryCompletion(userId, draftId)
      if (completed && !keepInput && session.isCurrentGeneration(generation) && ack && draftId === 'new') {
        await navigate({ to: '/sales/orders/$orderId', params: { orderId: ack.Id }, replace: true })
      }
    } finally {
      setWorking(false)
    }
  }

  return <section className="state-card">
    {!keepInput && <Link className="back-link" to="/sales/orders">{t.back}</Link>}
    <p role="alert">{ack ? t.draftAckCleanup : t.draftRejectedCleanup}</p>
    {receiptInTab && <p>{t.draftReceiptInTab}</p>}
    {ack && draftId === 'new' && <Link to="/sales/orders/$orderId" params={{ orderId: ack.Id }}>{t.openSavedDraft}</Link>}
    <Button disabled={working} onClick={() => void retry()}>{t.retryDraftCleanup}</Button>
  </section>
}
