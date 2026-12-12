import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { useMobile, useQueryScope, useSession } from '../../app/gateway-context'
import { isInt64 } from '../../shared/api/decimal-input'
import { GatewayError } from '../../shared/api/errors'
import { useMessages } from '../../shared/i18n/messages'
import { ReadState } from '../../shared/ui/ReadState'
import { guardedRead } from '../session/session-store'

export function useOrder(id: string, { enabled = true, compare = false, verifyOnMount = false } = {}) {
  const { gateway, session } = useMobile()
  const { generation } = useSession()
  const scope = useQueryScope()
  return useQuery({
    queryKey: [...scope, compare ? 'compare-order' : 'order', id],
    enabled,
    ...(verifyOnMount ? { refetchOnMount: 'always' as const } : {}),
    ...(compare ? { staleTime: 0 } : {}),
    queryFn: ({ signal }) => guardedRead(session, generation, context => {
      if (!isInt64(id)) throw new GatewayError('NotFound')
      return gateway.retrieveOrder(id, signal, context)
    }),
  })
}

export function OrderReadState({ result }: { result: ReturnType<typeof useOrder> }) {
  const t = useMessages()
  return <section className="state-card">
    <Link className="back-link" to="/sales/orders">{t.back}</Link>
    <ReadState pending={result.isPending || result.isFetching} error={result.error} retry={() => void result.refetch()} />
  </section>
}
