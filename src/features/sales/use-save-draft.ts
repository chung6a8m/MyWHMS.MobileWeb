import { useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useMobile } from '../../app/gateway-context'
import { saveAckSchema } from '../../shared/api/contracts'
import type { SaveAck } from '../../shared/api/contracts'
import { GatewayError } from '../../shared/api/errors'
import type { ErrorCode } from '../../shared/api/errors'
import type { DraftSubmission } from './draft-state'
import type { BlockedReason } from '../../shared/api/errors'

type SaveState =
  | { status: 'idle' | 'saving' | 'saved' | 'outcomeUnknown' }
  | { status: 'rejected'; code: ErrorCode }

const sessionFailures = new Set<ErrorCode>([
  'NotLoggedIn', 'AccountChanged', 'AccountInactive', 'AccessRevoked', 'WarehouseScopeDenied',
  'ContractMismatch', 'AntiforgeryRejected',
])

function explicitRejection(error: unknown) {
  if (!(error instanceof GatewayError)) return null
  const { code } = error
  return sessionFailures.has(code) || code === 'ValidationError' || code === 'NotFound' ||
    code === 'SalesOrderRevisionConflict' ? code : null
}

export function useSaveDraft(userId: string, draftId: string, onSaved: (ack: SaveAck, sent: DraftSubmission) => void) {
  const { gateway, session, memory } = useMobile()
  const busy = useRef(false)
  const [state, setState] = useState<SaveState>(() => {
    if (memory.hasUnconfirmedSave(userId, draftId)) return { status: 'outcomeUnknown' }
    if (memory.read(userId, draftId)?.conflict) return { status: 'rejected', code: 'SalesOrderRevisionConflict' }
    return { status: 'idle' }
  })
  const { mutateAsync } = useMutation({
    mutationFn: async ({ sent, generation, attemptId }: {
      sent: DraftSubmission; generation: number; attemptId?: string
    }) => {
      if (!navigator.onLine) throw new GatewayError('Offline')
      session.ensureCanSave(sent.input, userId, generation)
      if (memory.orderAction(userId, draftId)) throw new GatewayError('SalesOrderActionBlocked')
      if (memory.hasUnconfirmedSave(userId, draftId)) throw new GatewayError('OutcomeUnknown')
      if (!await memory.beginSave(userId, draftId, sent.snapshot, sent.input.WarehouseId, attemptId)) {
        throw new GatewayError('DraftStorageUnavailable')
      }
      let context
      try {
        if (!navigator.onLine) throw new GatewayError('Offline')
        context = session.ensureCanSave(sent.input, userId, generation)
      } catch (error) {
        await memory.finishSave(userId, draftId, attemptId, 'rejected')
        throw error
      }
      return gateway.mode === 'live' ? gateway.saveDraft(sent.input, context) : gateway.saveDraft(sent.input)
    },
    retry: false,
    networkMode: 'always',
  })

  async function save(submission: DraftSubmission) {
    if (busy.current || memory.orderAction(userId, draftId) || memory.hasUnconfirmedSave(userId, draftId) ||
        memory.read(userId, draftId)?.conflict) return
    if (!navigator.onLine) {
      setState({ status: 'rejected', code: 'Offline' })
      return
    }
    const { generation } = session.getSnapshot()
    const sent = structuredClone(submission)
    busy.current = true
    setState({ status: 'saving' })
    try {
      await send(sent, generation)
    } finally {
      busy.current = false
    }
  }

  async function send(sent: DraftSubmission, generation: number) {
    const attemptId = memory.durable ? crypto.randomUUID() : undefined
    let ack: SaveAck
    try {
      await session.preflightSave()
      if (!session.isCurrentGeneration(generation)) return
      const result = saveAckSchema.safeParse(await mutateAsync({ sent, generation, attemptId }))
      if (!result.success || (sent.input.Id && result.data.Id !== sent.input.Id)) throw new GatewayError('OutcomeUnknown')
      ack = result.data
    } catch (error) {
      if (!session.isCurrentGeneration(generation) || memory.pendingCompletion(userId, draftId)) return
      const dispatched = memory.hasUnconfirmedSave(userId, draftId)
      const code = dispatched ? explicitRejection(error)
        : error instanceof GatewayError ? error.code : 'BackendContractUnavailable'
      if (!code) {
        setState({ status: 'outcomeUnknown' })
        return
      }
      await memory.finishSave(userId, draftId, attemptId, code === 'SalesOrderRevisionConflict' ? 'conflict' : 'rejected')
      if (!session.isCurrentGeneration(generation)) return
      setState({ status: 'rejected', code })
      if (sessionFailures.has(code) && (code !== 'AntiforgeryRejected' || gateway.mode === 'live')) {
        session.block(code as BlockedReason)
      }
      return
    }
    if (!session.isCurrentGeneration(generation)) return
    if (!await memory.finishSave(userId, draftId, attemptId, ack)) return
    if (!session.isCurrentGeneration(generation)) return
    setState({ status: 'saved' })
    onSaved(ack, sent)
  }

  return { save, state, resetSave: () => setState({ status: 'idle' }) }
}
