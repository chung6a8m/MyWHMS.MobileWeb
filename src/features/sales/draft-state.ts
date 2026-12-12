import type { DraftForm } from './draft-form'
import type { DraftSaveInput } from '../../shared/api/contracts'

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

export function createDraftMemory() {
  const entries = new Map<string, DraftSnapshot>()
  const unconfirmed = new Set<string>()
  const key = (userId: string, draftId: string) => JSON.stringify([userId, draftId])
  return {
    read(userId: string, draftId: string) {
      const entry = entries.get(key(userId, draftId))
      return entry ? structuredClone(entry) : undefined
    },
    write(userId: string, draftId: string, snapshot: DraftSnapshot) {
      const draftKey = key(userId, draftId)
      if (!unconfirmed.has(draftKey)) {
        entries.set(draftKey, structuredClone({ ...snapshot, conflict: entries.get(draftKey)?.conflict }))
      }
    },
    discard(userId: string, draftId: string) {
      if (!unconfirmed.has(key(userId, draftId))) entries.delete(key(userId, draftId))
    },
    discardRecoveryInput(userId: string, draftId: string) {
      // An explicit discard can remove the input while preserving the unknown-save lock.
      entries.delete(key(userId, draftId))
    },
    beginSave(userId: string, draftId: string, snapshot: DraftSnapshot) {
      const draftKey = key(userId, draftId)
      if (unconfirmed.has(draftKey)) return false
      entries.set(draftKey, structuredClone(snapshot))
      unconfirmed.add(draftKey)
      return true
    },
    clearUnconfirmed(userId: string, draftId: string) {
      unconfirmed.delete(key(userId, draftId))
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
