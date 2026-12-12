import type { DraftForm } from './draft-form'

export interface DraftSnapshot {
  form: DraftForm
  revision: string | undefined
  highestLineId: string | null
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
      entries.set(key(userId, draftId), structuredClone(snapshot))
    },
    discard(userId: string, draftId: string) {
      if (!unconfirmed.has(key(userId, draftId))) entries.delete(key(userId, draftId))
    },
    markUnconfirmed(userId: string, draftId: string) {
      unconfirmed.add(key(userId, draftId))
    },
    clearUnconfirmed(userId: string, draftId: string) {
      unconfirmed.delete(key(userId, draftId))
    },
    hasUnconfirmedSave(userId: string, draftId: string) {
      return unconfirmed.has(key(userId, draftId))
    },
  }
}

export type DraftMemory = ReturnType<typeof createDraftMemory>
