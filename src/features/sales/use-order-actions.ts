import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Dialog, Toast } from 'antd-mobile'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMobile, useQueryScope, useSession } from '../../app/gateway-context'
import type { OrderDetails } from '../../shared/api/contracts'
import { GatewayError } from '../../shared/api/errors'
import type { ErrorCode } from '../../shared/api/errors'
import { orderActionRules } from '../../shared/api/order-actions'
import type { OrderAction } from '../../shared/api/order-actions'
import { useMessages } from '../../shared/i18n/messages'
import { sessionBlockedReason } from '../session/session-store'
import type { OrderActionAttempt } from './draft-state'
import type { useOrder } from './use-order'

type Attempt = OrderActionAttempt & { phase: 'pending' }
const knownRejections = new Set<ErrorCode>([
  'ValidationError', 'NotFound', 'InsufficientAvailableStock', 'SalesOrderPendingDeliveries',
  'ProductNotPhysical', 'SalesAmountOverflow', 'InventoryBusy',
])

export function useOrderActions(orderId: string, result: ReturnType<typeof useOrder>) {
  const { gateway, memory, session } = useMobile()
  const { context, generation } = useSession()
  const scope = useQueryScope()
  const userId = context?.UserId ?? ''
  const queryClient = useQueryClient()
  const t = useMessages()
  const attempt = useSyncExternalStore(memory.subscribe, () => memory.orderAction(userId, orderId))
  const draftWork = useSyncExternalStore(memory.subscribe, () => memory.hasDraftWork(userId, orderId))
  const deliveryReviewRequired = useSyncExternalStore(memory.subscribe, () => memory.needsDeliveryReview(userId, orderId))
  const [running, setRunning] = useState(false)
  const [notice, setNotice] = useState<ErrorCode | 'revisionAdvanced'>()
  const busy = useRef(false)
  const mounted = useRef(false)

  useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const currentRevision = result.isSuccess ? result.data.summary.Revision : undefined
  useEffect(() => {
    if (attempt?.phase === 'acknowledged' && currentRevision && BigInt(currentRevision) > BigInt(attempt.revision)) {
      memory.setOrderAction(userId, orderId)
    }
  }, [attempt, currentRevision, memory, orderId, userId])

  const { mutateAsync } = useMutation({
    mutationFn: (sent: Attempt) => {
      if (!navigator.onLine) throw new GatewayError('Offline')
      const verified = session.ensureMutationContext(userId, generation)
      if (!verified.Permissions.includes(orderActionRules[sent.action].permission)) {
        throw new GatewayError('AccessRevoked')
      }
      const current = queryClient.getQueryData<OrderDetails>([...scope, 'order', orderId])
      if (!current || current.summary.Revision !== sent.revision ||
          !orderActionRules[sent.action].from.includes(current.summary.State)) {
        throw new GatewayError('SalesOrderRevisionConflict')
      }
      if (!verified.Warehouses.some(warehouse => warehouse.Id === current.summary.WarehouseId)) {
        throw new GatewayError('WarehouseScopeDenied')
      }
      if (sent.action !== 'Confirm' &&
          (memory.needsDeliveryReview(userId, orderId) || current.hasOpenDeliveries !== false)) {
        throw new GatewayError('SalesOrderPendingDeliveries')
      }
      if (!mounted.current || !gateway.actOnOrder || memory.orderAction(userId, orderId) ||
          memory.hasDraftWork(userId, orderId)) throw new GatewayError('SalesOrderActionBlocked')
      memory.setOrderAction(userId, orderId, sent)
      return gateway.actOnOrder(sent.action, { Id: orderId, Revision: sent.revision }, verified)
    },
    retry: false,
    networkMode: 'always',
  })

  async function perform(action: OrderAction) {
    if (busy.current || !currentRevision || result.isFetching || !session.isCurrentGeneration(generation) ||
        memory.orderAction(userId, orderId) || memory.hasDraftWork(userId, orderId)) return
    if (action !== 'Confirm' && memory.needsDeliveryReview(userId, orderId)) return
    busy.current = true
    const sent: Attempt = { action, revision: currentRevision, phase: 'pending' }
    const [title, content] = {
      Confirm: [t.confirmOrder, t.confirmOrderHelp],
      Cancel: [t.cancelOrder, t.cancelOrderHelp],
      Close: [t.closeOrder, t.closeOrderHelp],
    }[action]
    try {
      const confirmed = await Dialog.confirm({ title, content, confirmText: t.continueAction, cancelText: t.backToOrder })
      if (!confirmed || !mounted.current || !session.isCurrentGeneration(generation)) return
      setNotice(undefined)
      if (!navigator.onLine) {
        setNotice('Offline')
        return
      }
      setRunning(true)
      await session.preflightSave()
      if (!session.isCurrentGeneration(generation) || !mounted.current) return
      await mutateAsync(sent)
      if (!session.isCurrentGeneration(generation)) {
        memory.setOrderAction(userId, orderId, { ...sent, phase: 'unknown' })
        return
      }
      memory.setOrderAction(userId, orderId, { ...sent, phase: 'acknowledged' })
      void queryClient.invalidateQueries({ queryKey: ['mobile'] })
      if (mounted.current) Toast.show({ content: t.actionDone, duration: 2400, position: 'bottom' })
    } catch (error) {
      const current = session.isCurrentGeneration(generation)
      const dispatched = memory.orderAction(userId, orderId) === sent
      const code = error instanceof GatewayError ? error.code : 'OutcomeUnknown'
      const reason = sessionBlockedReason(error)
      if (dispatched && (!current || (!reason && !knownRejections.has(code) && code !== 'SalesOrderRevisionConflict'))) {
        memory.setOrderAction(userId, orderId, { ...sent, phase: 'unknown' })
      } else if (current && code === 'SalesOrderRevisionConflict') {
        memory.setOrderAction(userId, orderId, { ...sent, phase: 'conflict' })
      } else if (current && code === 'SalesOrderPendingDeliveries') {
        memory.setDeliveryReview(userId, orderId, true)
        if (dispatched) memory.setOrderAction(userId, orderId)
      } else {
        if (dispatched) memory.setOrderAction(userId, orderId)
        if (current && reason) session.block(reason)
        else if (current && mounted.current) setNotice(code)
      }
    } finally {
      busy.current = false
      if (mounted.current) setRunning(false)
    }
  }

  async function review() {
    if (attempt?.phase === 'pending') return
    // Cancel an older in-flight detail request so its delivery state cannot clear this block.
    const refreshed = await result.refetch({ cancelRefetch: true })
    if (!refreshed.isSuccess || !session.isCurrentGeneration(generation)) return
    if (deliveryReviewRequired && refreshed.data.hasOpenDeliveries === false) {
      memory.setDeliveryReview(userId, orderId, false)
    }
    if (!attempt) {
      if (mounted.current) setNotice(undefined)
      return
    }
    if (memory.orderAction(userId, orderId) !== attempt ||
        BigInt(refreshed.data.summary.Revision) <= BigInt(attempt.revision)) return
    memory.setOrderAction(userId, orderId)
    if (mounted.current && attempt.phase === 'unknown') setNotice('revisionAdvanced')
  }

  return { attempt, draftWork, deliveryReviewRequired, locked: running || Boolean(attempt), notice, perform, review }
}
