import type { DraftForm } from './draft-form'
import type { DraftSaveInput } from '../../shared/api/contracts'
import type { OrderAction } from '../../shared/api/order-actions'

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

export function createDraftMemory() {
  const entries = new Map<string, DraftSnapshot>()
  const unconfirmed = new Set<string>()
  const actions = new Map<string, OrderActionAttempt>()
  const deliveryReviews = new Set<string>()
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach(listener => listener())
  const key = (userId: string, draftId: string) => JSON.stringify([userId, draftId])
  return {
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
        entries.set(draftKey, structuredClone({ ...snapshot, conflict: entries.get(draftKey)?.conflict }))
        if (!existed) notify()
      }
    },
    discard(userId: string, draftId: string) {
      if (!unconfirmed.has(key(userId, draftId)) && entries.delete(key(userId, draftId))) notify()
    },
    discardRecoveryInput(userId: string, draftId: string) {
      // An explicit discard can remove the input while preserving the unknown-save lock.
      if (entries.delete(key(userId, draftId))) notify()
    },
    beginSave(userId: string, draftId: string, snapshot: DraftSnapshot) {
      const draftKey = key(userId, draftId)
      if (unconfirmed.has(draftKey)) return false
      entries.set(draftKey, structuredClone(snapshot))
      unconfirmed.add(draftKey)
      notify()
      return true
    },
    clearUnconfirmed(userId: string, draftId: string) {
      if (unconfirmed.delete(key(userId, draftId))) notify()
    },
    markConflict(userId: string, draftId: string) {
      const entry = entries.get(key(userId, draftId))
      if (entry) entry.conflict = true
    },
    hasUnconfirmedSave(userId: string, draftId: string) {
      return unconfirmed.has(key(userId, draftId))
    },
  }
}

export type DraftMemory = ReturnType<typeof createDraftMemory>
