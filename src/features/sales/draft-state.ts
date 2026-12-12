import type { DraftForm } from './draft-form'
import type { DraftSaveInput } from '../../shared/api/contracts'
import type { OrderAction } from '../../shared/api/order-actions'
import type { createDraftStorage, SaveMarker, StoredDraft } from './draft-storage'

export interface DraftSnapshot {
  form: DraftForm
  revision: string | undefined
  highestLineId: string | null
  conflict?: boolean
}

export interface DraftSubmission {
  input: DraftSaveInput
  snapshot: DraftSnapshot
}

export interface OrderActionAttempt {
  action: OrderAction
  revision: string
  phase: 'pending' | 'acknowledged' | 'unknown' | 'conflict'
}

export type DraftStorageStatus = 'off' | 'loading' | 'ready' | 'writing' | 'stored' | 'unavailable' | 'otherTab' | 'denied'

interface StorageSlot {
  status: DraftStorageStatus
  stamp?: string
  queue: Promise<boolean>
}

export function createDraftMemory(storage?: ReturnType<typeof createDraftStorage>) {
  const entries = new Map<string, DraftSnapshot>()
  const unconfirmed = new Map<string, SaveMarker>()
  const slots = new Map<string, StorageSlot>()
  const actions = new Map<string, OrderActionAttempt>()
  const deliveryReviews = new Set<string>()
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(listener => listener())
  const key = (userId: string, draftId: string) => JSON.stringify([userId, draftId])

  function store(draftKey: string, snapshot?: DraftSnapshot, marker?: SaveMarker) {
    if (!storage) return Promise.resolve(true)
    const slot = slots.get(draftKey)
    if (!slot || ['loading', 'unavailable', 'otherTab', 'denied'].includes(slot.status)) return Promise.resolve(false)
    slot.status = 'writing'
    const work = slot.queue.then(async previousSucceeded => {
      if (!previousSucceeded) return false
      try {
        const next = await storage.replace(draftKey, slot.stamp, snapshot, marker)
        if (!next) {
          slot.status = 'otherTab'
          return false
        }
        slot.stamp = next.stamp
        if (slot.queue === work) slot.status = snapshot ? 'stored' : 'ready'
        return true
      } catch {
        slot.status = 'unavailable'
        return false
      } finally {
        notify()
      }
    })
    slot.queue = work
    notify()
    return work
  }

  return {
    durable: Boolean(storage),
    storageStatus(userId: string, draftId: string): DraftStorageStatus {
      return storage ? slots.get(key(userId, draftId))?.status ?? 'loading' : 'off'
    },
    async restore(userId: string, draftId: string, allows: (record: StoredDraft) => boolean, isCurrent: () => boolean) {
      if (!storage) return
      const draftKey = key(userId, draftId)
      await slots.get(draftKey)?.queue
      if (!isCurrent()) return
      const slot: StorageSlot = { status: 'loading', queue: Promise.resolve(true) }
      slots.set(draftKey, slot)
      try {
        const record = await storage.read(draftKey)
        if (!isCurrent() || slots.get(draftKey) !== slot) return
        const isNew = draftId === 'new'
        if ((record?.snapshot && (record.snapshot.revision === undefined) !== isNew) ||
            (record?.unconfirmed && (record.unconfirmed.revision === undefined) !== isNew)) {
          slot.status = 'unavailable'
          return
        }
        if (record && !allows(record)) {
          slot.status = 'denied'
          return
        }
        slot.stamp = record?.stamp
        const snapshot = record?.snapshot
        if (snapshot) entries.set(draftKey, { ...snapshot, revision: snapshot.revision })
        else entries.delete(draftKey)
        if (record?.unconfirmed) unconfirmed.set(draftKey, record.unconfirmed)
        else unconfirmed.delete(draftKey)
        slot.status = snapshot ? 'stored' : 'ready'
      } catch {
        slot.status = 'unavailable'
      } finally {
        if (isCurrent()) notify()
      }
    },
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    hasDraftWork(userId: string, draftId: string) {
      const draftKey = key(userId, draftId)
      return entries.has(draftKey) || unconfirmed.has(draftKey)
    },
    orderAction(userId: string, orderId: string) {
      return actions.get(key(userId, orderId))
    },
    setOrderAction(userId: string, orderId: string, attempt?: OrderActionAttempt) {
      const orderKey = key(userId, orderId)
      if (attempt) actions.set(orderKey, attempt)
      else actions.delete(orderKey)
      notify()
    },
    needsDeliveryReview(userId: string, orderId: string) {
      return deliveryReviews.has(key(userId, orderId))
    },
    setDeliveryReview(userId: string, orderId: string, required: boolean) {
      const orderKey = key(userId, orderId)
      if (required) deliveryReviews.add(orderKey)
      else deliveryReviews.delete(orderKey)
      notify()
    },
    read(userId: string, draftId: string) {
      const entry = entries.get(key(userId, draftId))
      return entry ? structuredClone(entry) : undefined
    },
    write(userId: string, draftId: string, snapshot: DraftSnapshot) {
      const draftKey = key(userId, draftId)
      if (!unconfirmed.has(draftKey)) {
        const existed = entries.has(draftKey)
        const entry = structuredClone({ ...snapshot, conflict: entries.get(draftKey)?.conflict })
        entries.set(draftKey, entry)
        void store(draftKey, entry)
        if (!existed) notify()
      }
    },
    discard(userId: string, draftId: string) {
      const draftKey = key(userId, draftId)
      if (!unconfirmed.has(draftKey) && entries.delete(draftKey)) {
        void store(draftKey)
        notify()
      }
    },
    async discardRecoveryInput(userId: string, draftId: string, reviewedRevision?: string) {
      const draftKey = key(userId, draftId)
      const marker = unconfirmed.get(draftKey)
      const reconciled = marker?.revision && reviewedRevision && BigInt(reviewedRevision) > BigInt(marker.revision)
      // An explicit discard can remove the input while preserving the unknown-save lock.
      if (!await store(draftKey, undefined, reconciled ? undefined : marker)) return false
      entries.delete(draftKey)
      if (reconciled) unconfirmed.delete(draftKey)
      notify()
      return true
    },
    async beginSave(userId: string, draftId: string, snapshot: DraftSnapshot, warehouseId: number) {
      const draftKey = key(userId, draftId)
      if (unconfirmed.has(draftKey)) return false
      const marker = { warehouseId, revision: snapshot.revision }
      const entry = structuredClone(snapshot)
      unconfirmed.set(draftKey, marker)
      entries.set(draftKey, entry)
      notify()
      if (await store(draftKey, entry, marker)) return true
      unconfirmed.delete(draftKey)
      notify()
      return false
    },
    async finishSave(userId: string, draftId: string, outcome: 'saved' | 'rejected' | 'conflict') {
      const draftKey = key(userId, draftId)
      if (!unconfirmed.has(draftKey)) return
      const entry = entries.get(draftKey)
      const remaining = outcome === 'saved' || !entry ? undefined : { ...entry, conflict: outcome === 'conflict' }
      await store(draftKey, remaining)
      if (remaining) entries.set(draftKey, remaining)
      else entries.delete(draftKey)
      unconfirmed.delete(draftKey)
      notify()
    },
    hasUnconfirmedSave(userId: string, draftId: string) {
      return unconfirmed.has(key(userId, draftId))
    },
    unconfirmedRevision(userId: string, draftId: string) {
      return unconfirmed.get(key(userId, draftId))?.revision
    },
  }
}

export type DraftMemory = ReturnType<typeof createDraftMemory>
