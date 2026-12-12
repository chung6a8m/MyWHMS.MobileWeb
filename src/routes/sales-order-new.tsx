import { SalesDraftEditor } from '../features/sales/SalesDraftEditor'
import { DraftStorageGate } from '../features/sales/DraftStorageGate'
import { canStartDraft } from '../features/sales/draft-form'
import { useSession } from '../app/gateway-context'

export function SalesOrderNewRoute() {
  const { context } = useSession()
  return <DraftStorageGate draftId="new" allowed={canStartDraft(context, true)}>
    <SalesDraftEditor initial={null} />
  </DraftStorageGate>
}
