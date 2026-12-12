import type { DraftForm } from './draft-form'
import type { DraftSaveInput } from '../../shared/api/contracts'
import type { OrderAction } from '../../shared/api/order-actions'
import type { createDraftStorage, SaveMarker, SaveResolution } from './draft-storage'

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
  localOnly?: boolean
  queue: Promise<boolean>
}

export interface PendingCompletion {
  marker: SaveMarker
  resolution: SaveResolution
  retainedReceipt: boolean
}

export function createDraftMemory(storage?: ReturnType<typeof createDraftStorage>) {
  const entries = new Map<string, DraftSnapshot>()
  const unconfirmed = new Map<string, SaveMarker>()
  const pendingCompletions = new Map<string, PendingCompletion>()
  const completing = new Map<string, Promise<boolean>>()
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
        if (slot.queue === work) {
          slot.localOnly = false
          slot.status = snapshot ? 'stored' : 'ready'
        }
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

  function complete(draftKey: string, marker: SaveMarker, resolution: SaveResolution) {
    const inProgress = completing.get(draftKey)
    if (inProgress) return inProgress
    const slot = slots.get(draftKey)
    const attemptId = marker.attemptId
    if (!storage || !attemptId) {
      const entry = entries.get(draftKey)
      if (typeof resolution === 'string' && entry) entry.conflict = resolution === 'conflict'
      else entries.delete(draftKey)
      unconfirmed.delete(draftKey)
      notify()
      return Promise.resolve(true)
    }
    const work = storage.complete(draftKey, attemptId, resolution).then(next => {
      storage.forgetAck(attemptId)
      pendingCompletions.delete(draftKey)
      unconfirmed.delete(draftKey)
      // The sent snapshot was persisted before dispatch. Any local-only input is separate work.
      if (slot?.localOnly) {
        slot.status = 'otherTab'
        return true
      }
      if (next?.snapshot) entries.set(draftKey, { ...next.snapshot, revision: next.snapshot.revision })
      else entries.delete(draftKey)
      if (slot) {
        slot.stamp = next?.stamp
        slot.status = next ? next.snapshot ? 'stored' : 'ready' : 'otherTab'
      }
      return true
    }).catch(() => {
      const retainedReceipt = typeof resolution !== 'string' && storage.retainAck(attemptId, resolution)
      pendingCompletions.set(draftKey, { marker, resolution, retainedReceipt })
      if (slot) slot.status = slot.localOnly ? 'otherTab' : 'unavailable'
      return false
    }).finally(() => {
      completing.delete(draftKey)
      notify()
    })
    completing.set(draftKey, work)
    if (slot) slot.queue = work
    return work
  }

  return {
    durable: Boolean(storage),
    storageStatus(userId: string, draftId: string): DraftStorageStatus {
      return storage ? slots.get(key(userId, draftId))?.status ?? 'loading' : 'off'
    },
    hasLocalOnlyInput(userId: string, draftId: string) {
      return Boolean(slots.get(key(userId, draftId))?.localOnly)
    },
    async restore(userId: string, draftId: string, permits: (warehouse: number | null | undefined) => boolean,
      isCurrent: () => boolean) {
      if (!storage) return
      const draftKey = key(userId, draftId)
      const previous = slots.get(draftKey)
      await previous?.queue
      if (!isCurrent()) return
      const slot: StorageSlot = {
        status: 'loading', stamp: previous?.stamp, localOnly: previous?.localOnly, queue: Promise.resolve(true),
      }
      slots.set(draftKey, slot)
      if ((slot.localOnly && !permits(entries.get(draftKey)?.form.warehouseId)) ||
          !permits(pendingCompletions.get(draftKey)?.marker.warehouseId)) {
        slot.status = 'denied'
        notify()
        return
      }
      try {
        const record = await storage.read(draftKey)
        if (!isCurrent() || slots.get(draftKey) !== slot) return
        const isNew = draftId === 'new'
        if ((record?.snapshot && (record.snapshot.revision === undefined) !== isNew) ||
            (record?.unconfirmed && (record.unconfirmed.revision === undefined) !== isNew)) {
          slot.status = 'unavailable'
          return
        }
        if (!permits(record?.snapshot?.form.warehouseId) || !permits(record?.unconfirmed?.warehouseId)) {
          slot.status = 'denied'
          return
        }
        const marker = record?.unconfirmed
        const receipt = marker?.attemptId ? storage.readAck(marker.attemptId) : undefined
        const nextRevision = marker?.revision ? (BigInt(marker.revision) + 1n).toString() : '1'
        if (marker && receipt && (isNew || receipt.Id === draftId) && receipt.Revision === nextRevision) {
          if (!slot.localOnly) unconfirmed.set(draftKey, marker)
          pendingCompletions.set(draftKey, { marker, resolution: receipt, retainedReceipt: true })
        }
        if (pendingCompletions.has(draftKey)) {
          slot.status = slot.localOnly ? 'otherTab' : 'unavailable'
          return
        }
        if (slot.localOnly) {
          // Keeping the old stamp prevents retry from overwriting another tab's newer record.
          slot.status = record?.stamp === slot.stamp ? 'unavailable' : 'otherTab'
          return
        }
        slot.stamp = record?.stamp
        const snapshot = record?.snapshot
        if (snapshot) entries.set(draftKey, { ...snapshot, revision: snapshot.revision })
        else entries.delete(draftKey)
        if (marker) unconfirmed.set(draftKey, marker)
        else unconfirmed.delete(draftKey)
        slot.status = snapshot ? 'stored' : 'ready'
      } catch {
        if (!permits(entries.get(draftKey)?.form.warehouseId) || !permits(unconfirmed.get(draftKey)?.warehouseId)) {
          slot.status = 'denied'
        } else {
          slot.status = slot.localOnly && pendingCompletions.has(draftKey) ? 'otherTab' : 'unavailable'
        }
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
      const draftKey = key(userId, draftId)
      const completion = pendingCompletions.get(draftKey)
      if (completion && typeof completion.resolution !== 'string' && !slots.get(draftKey)?.localOnly) return undefined
      const entry = entries.get(draftKey)
      return entry ? structuredClone(entry) : undefined
    },
    write(userId: string, draftId: string, snapshot: DraftSnapshot) {
      const draftKey = key(userId, draftId)
      if (!unconfirmed.has(draftKey)) {
        const existed = entries.has(draftKey)
        const entry = structuredClone({ ...snapshot, conflict: entries.get(draftKey)?.conflict })
        entries.set(draftKey, entry)
        const slot = slots.get(draftKey)
        if (slot) slot.localOnly = true
        void store(draftKey, entry)
        if (!existed) notify()
      }
    },
    canRetryInput(userId: string, draftId: string) {
      const draftKey = key(userId, draftId)
      const slot = slots.get(draftKey)
      return Boolean(slot?.localOnly && slot.status === 'unavailable' && !unconfirmed.has(draftKey) &&
        !pendingCompletions.has(draftKey))
    },
    retryInput(userId: string, draftId: string) {
      const draftKey = key(userId, draftId)
      const slot = slots.get(draftKey)
      const snapshot = entries.get(draftKey)
      if (!slot?.localOnly || slot.status !== 'unavailable' || !snapshot || unconfirmed.has(draftKey) ||
          pendingCompletions.has(draftKey)) return
      slot.queue = Promise.resolve(true)
      slot.status = 'ready'
      return store(draftKey, snapshot)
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
    async beginSave(userId: string, draftId: string, snapshot: DraftSnapshot, warehouseId: number, attemptId?: string) {
      const draftKey = key(userId, draftId)
      if (unconfirmed.has(draftKey)) return false
      const marker = { attemptId, warehouseId, revision: snapshot.revision }
      const entry = structuredClone(snapshot)
      unconfirmed.set(draftKey, marker)
      entries.set(draftKey, entry)
      notify()
      if (await store(draftKey, entry, marker)) return true
      unconfirmed.delete(draftKey)
      notify()
      return false
    },
    finishSave(userId: string, draftId: string, attemptId: string | undefined, resolution: SaveResolution) {
      const draftKey = key(userId, draftId)
      const marker = unconfirmed.get(draftKey)
      return !marker || marker.attemptId !== attemptId ? Promise.resolve(true) : complete(draftKey, marker, resolution)
    },
    pendingCompletion(userId: string, draftId: string) {
      return pendingCompletions.get(key(userId, draftId))
    },
    retryCompletion(userId: string, draftId: string) {
      const draftKey = key(userId, draftId)
      const pending = pendingCompletions.get(draftKey)
      return pending ? complete(draftKey, pending.marker, pending.resolution) : Promise.resolve(false)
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
