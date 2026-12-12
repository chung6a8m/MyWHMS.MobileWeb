import { useEffect, useState } from 'react'
import { useParams } from '@tanstack/react-router'
import { useMobile, useSession } from '../app/gateway-context'
import { DraftStorageGate, useDraftStorageStatus } from '../features/sales/DraftStorageGate'
import { canUpdateDraft } from '../features/sales/draft-form'
import { SalesDraftEditor } from '../features/sales/SalesDraftEditor'
import { SalesDraftRecovery } from '../features/sales/SalesDraftRecovery'
import { SalesOrderActions } from '../features/sales/SalesOrderActions'
import { SalesOrderView } from '../features/sales/SalesOrderView'
import { OrderReadState, useOrder } from '../features/sales/use-order'
import { useOrderActions } from '../features/sales/use-order-actions'
import { GatewayError } from '../shared/api/errors'
import { useMessages } from '../shared/i18n/messages'
import { ReadState } from '../shared/ui/ReadState'

export function SalesOrderDetailRoute() {
  const { orderId } = useParams({ from: '/sales/orders/$orderId' })
  return <SalesOrderDetail key={orderId} orderId={orderId} />
}

function SalesOrderDetail({ orderId }: { orderId: string }) {
  const { gateway, memory } = useMobile()
  const live = gateway.mode === 'live'
  const { context } = useSession()
  const result = useOrder(orderId, { verifyOnMount: memory.durable })
  const actions = useOrderActions(orderId, result)
  const storageStatus = useDraftStorageStatus(context?.UserId ?? '', orderId)
  const t = useMessages()
  const [verifiedThisOpen, setVerifiedThisOpen] = useState(false)
  const freshOrder = result.isFetchedAfterMount && result.isSuccess
  useEffect(() => {
    if (freshOrder) setVerifiedThisOpen(true)
  }, [freshOrder])
  const hidesDocument = result.error instanceof GatewayError && [
    'NotFound', 'WarehouseScopeDenied', 'AccessRevoked', 'NotLoggedIn',
    'AccountChanged', 'AccountInactive', 'ContractMismatch',
  ].includes(result.error.code)
  if (!result.data || hidesDocument) return <OrderReadState result={result} />
  const canUpdate = canUpdateDraft(context, true)
  const editable = !live || (canUpdate && !result.data.unsupported.length)
  if (memory.durable && canUpdate && !verifiedThisOpen && !freshOrder) {
    return <OrderReadState result={result} />
  }
  const storageUnsafe = canUpdate && memory.durable && ['unavailable', 'otherTab', 'loading'].includes(storageStatus)
  return <DraftStorageGate draftId={orderId} warehouseId={result.data.summary.WarehouseId} allowed={canUpdate}>
    {storageUnsafe && !editable && <p role="alert">{storageStatus === 'otherTab' ? t.draftOtherTab : t.draftStorageError}</p>}
    {result.isRefetchError && <div className="state-card">
      <p>{editable ? t.staleOrder : t.staleOrderReadOnly}</p>
      <ReadState pending={result.isFetching} error={result.error}
        retry={() => void (actions.deliveryReviewRequired ? actions.review() : result.refetch())} />
    </div>}
    {editable ? <SalesDraftEditor initial={result.data} readFailed={result.isRefetchError || memory.durable && result.isFetching}
      actionLocked={actions.locked} />
      : <>
        <SalesOrderView order={result.data} />
        <SalesDraftRecovery order={result.data.summary} />
      </>}
    {live && gateway.actOnOrder && <SalesOrderActions order={result.data} context={context} state={actions}
      loading={result.isFetching} readFailed={result.isRefetchError || storageUnsafe} />}
  </DraftStorageGate>
}
