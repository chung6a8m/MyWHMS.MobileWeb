import { useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { useMobile } from '../../app/gateway-context'
import { saveAckSchema } from '../../shared/api/contracts'
import type { DraftSaveInput, SaveAck } from '../../shared/api/contracts'
import { GatewayError } from '../../shared/api/errors'
import type { ErrorCode } from '../../shared/api/errors'
import type { DraftSubmission } from './draft-state'

type SaveState =
  | { status: 'idle' | 'saving' | 'saved' | 'outcomeUnknown' }
  | { status: 'rejected'; code: ErrorCode }

function explicitRejection(error: unknown) {
  if (!(error instanceof GatewayError)) return null
  switch (error.code) {
    case 'NotLoggedIn':
    case 'AccountChanged':
    case 'AccountInactive':
    case 'AccessRevoked':
    case 'WarehouseScopeDenied':
    case 'ContractMismatch':
    case 'AntiforgeryRejected':
    case 'ValidationError':
    case 'SalesOrderRevisionConflict':
      return error.code
    default:
      return null
  }
}

export function useSaveDraft(userId: string, draftId: string, onSaved: (ack: SaveAck, sent: DraftSubmission) => void) {
  const { gateway, session, memory } = useMobile()
  const [state, setState] = useState<SaveState>(() => ({
    status: memory.hasUnconfirmedSave(userId, draftId) ? 'outcomeUnknown' : 'idle',
  }))
  const { mutateAsync } = useMutation({
    mutationFn: (input: DraftSaveInput) => gateway.saveDraft(input),
    retry: false,
    networkMode: 'always',
  })

  async function save(submission: DraftSubmission) {
    if (memory.hasUnconfirmedSave(userId, draftId)) return
    if (!navigator.onLine) {
      setState({ status: 'rejected', code: 'Offline' })
      return
    }
    try {
      if (session.getSnapshot().context?.UserId !== userId) throw new GatewayError('AccountChanged')
      session.ensureCanSave(submission.input)
    } catch (error) {
      setState({ status: 'rejected', code: error instanceof GatewayError ? error.code : 'ValidationError' })
      return
    }
    const { generation } = session.getSnapshot()
    const sent = structuredClone(submission)
    if (!memory.beginSave(userId, draftId, sent.snapshot)) return
    setState({ status: 'saving' })
    let ack: SaveAck
    try {
      const result = saveAckSchema.safeParse(await mutateAsync(sent.input))
      if (!result.success || (sent.input.Id && result.data.Id !== sent.input.Id)) throw new GatewayError('OutcomeUnknown')
      ack = result.data
    } catch (error) {
      if (!session.isCurrentGeneration(generation)) return
      const code = explicitRejection(error)
      if (!code) {
        setState({ status: 'outcomeUnknown' })
        return
      }
      memory.clearUnconfirmed(userId, draftId)
      setState({ status: 'rejected', code })
      if (code === 'NotLoggedIn' || code === 'AccountChanged' || code === 'AccountInactive' ||
          code === 'AccessRevoked' || code === 'WarehouseScopeDenied' || code === 'ContractMismatch') {
        session.block(code)
      }
      return
    }
    if (!session.isCurrentGeneration(generation)) return
    memory.clearUnconfirmed(userId, draftId)
    setState({ status: 'saved' })
    onSaved(ack, sent)
  }

  return { save, state }
}
