import { z } from 'zod'
import { entityId, int64Schema } from '../../shared/api/contracts'
import type { DraftSnapshot } from './draft-state'

const lifetime = 24 * 60 * 60 * 1000
const storeName = 'drafts'
const snapshotSchema = z.strictObject({
  form: z.strictObject({
    warehouseId: entityId.nullable(),
    customer: z.strictObject({ Id: entityId, Name: z.string() }).nullable(),
    orderDate: z.string(),
    lines: z.array(z.strictObject({
      LineId: int64Schema, ProductId: entityId, ProductName: z.string(),
      UnitMeasureId: entityId, UnitName: z.string(), Quantity: z.string(), UnitPrice: z.string(),
      productFacts: z.strictObject({ Physical: z.boolean(), BaseUnitMeasureId: entityId }).nullable(),
    })),
  }),
  revision: int64Schema.optional(),
  highestLineId: int64Schema.nullable(),
  conflict: z.boolean().optional(),
})

const recordSchema = z.strictObject({
  version: z.literal(1),
  stamp: z.string().min(1),
  snapshot: snapshotSchema.optional(),
  expiresAt: z.int().positive().optional(),
  unconfirmed: z.strictObject({ warehouseId: entityId, revision: int64Schema.optional() }).optional(),
}).refine(({ snapshot, expiresAt, unconfirmed }) => Boolean(snapshot) === Boolean(expiresAt) &&
  (!snapshot || !unconfirmed || (snapshot.revision === unconfirmed.revision &&
    snapshot.form.warehouseId === unconfirmed.warehouseId)))

export type StoredDraft = z.infer<typeof recordSchema>
export type SaveMarker = NonNullable<StoredDraft['unconfirmed']>

export function createDraftStorage() {
  let database: Promise<IDBDatabase> | undefined

  function open() {
    database ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('MyWHMS.MobileWeb.Drafts', 1)
      request.onupgradeneeded = () => request.result.createObjectStore(storeName).createIndex('expiry', 'expiresAt')
      request.onerror = () => reject(request.error)
      request.onblocked = () => reject(new Error('Draft storage upgrade blocked'))
      request.onsuccess = () => {
        const db = request.result
        db.onversionchange = () => db.close()
        resolve(db)
      }
    })
    return database
  }

  async function access<T>(key: string, sweep: boolean, update: (current: StoredDraft | undefined, store: IDBObjectStore) => T) {
    const db = await open()
    return new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite', { durability: 'strict' })
      const store = transaction.objectStore(storeName)
      let result: T
      transaction.oncomplete = () => resolve(result)
      transaction.onabort = () => reject(transaction.error ?? new Error('Draft storage transaction aborted'))
      if (sweep) {
        const expired = store.index('expiry').openCursor(IDBKeyRange.upperBound(Date.now()))
        expired.onsuccess = () => {
          const cursor = expired.result
          if (!cursor) return
          const parsed = recordSchema.safeParse(cursor.value)
          if (parsed.success) {
            const { version, stamp, unconfirmed } = parsed.data
            cursor.update({ version, stamp, unconfirmed })
          }
          cursor.continue()
        }
      }
      const request = store.get(key)
      request.onsuccess = () => {
        try {
          const record = request.result === undefined ? undefined : recordSchema.parse(request.result)
          // The sweep cursor can visit this key after get(). Both reads apply expiry.
          if (sweep && record?.expiresAt && record.expiresAt <= Date.now()) {
            result = update({ version: record.version, stamp: record.stamp, unconfirmed: record.unconfirmed }, store)
          } else {
            result = update(record, store)
          }
        } catch {
          transaction.abort()
        }
      }
    })
  }

  return {
    read(key: string) {
      return access(key, true, current => current)
    },
    replace(key: string, expectedStamp: string | undefined, snapshot?: DraftSnapshot, unconfirmed?: SaveMarker) {
      return access(key, false, (current, store) => {
        if (current?.stamp !== expectedStamp) return null
        const next = recordSchema.parse({ version: 1, stamp: crypto.randomUUID(), snapshot,
          expiresAt: snapshot ? Date.now() + lifetime : undefined, unconfirmed })
        store.put(next, key)
        return next
      })
    },
  }
}
