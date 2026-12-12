import { useId, useState } from 'react'
import { Button } from 'antd-mobile'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMobile, useQueryScope, useSession } from '../../app/gateway-context'
import type { Page, Search } from '../../shared/api/contracts'
import type { MobileBootstrapV1 } from '../../shared/api/contracts'
import { useMessages } from '../../shared/i18n/messages'
import { Pagination } from '../../shared/ui/Pagination'
import { ReadState } from '../../shared/ui/ReadState'
import { guardedRead } from '../session/session-store'

export function LookupPicker<T extends { Id: number; Name: string }>({
  kind, warehouseId, search, onSelect, describe,
}: {
  kind: 'customer' | 'product'; warehouseId: number | null
  search: (query: Search, signal: AbortSignal, context: MobileBootstrapV1) => Promise<Page<T>>
  onSelect: (item: T) => void; describe?: (item: T) => string
}) {
  const t = useMessages()
  const id = useId()
  const [text, setText] = useState('')
  const [skip, setSkip] = useState(0)
  const take = 6
  const { session } = useMobile()
  const { generation } = useSession()
  const scope = useQueryScope(warehouseId)
  const queryClient = useQueryClient()
  const queryKey = [...scope, kind, text, skip]
  const result = useQuery({
    queryKey,
    queryFn: ({ signal }) => guardedRead(session, generation, context => search({ text, skip, take }, signal, context)),
  })
  const label = kind === 'customer' ? t.searchCustomer : t.searchProduct
  function select(id: number) {
    const current = queryClient.getQueryState<Page<T>>(queryKey)
    if (current?.status !== 'success' || current.fetchStatus !== 'idle') return
    const item = current.data?.items.find(option => option.Id === id)
    if (item) onSelect(item)
  }
  return (
    <>
      <label className="sr-only" htmlFor={id}>{label}</label>
      <input className="search" id={id} type="search" placeholder={label} value={text}
        data-panel-focus onChange={event => { setText(event.target.value); setSkip(0) }} />
      {result.isSuccess && result.fetchStatus === 'idle' ? (
        <>
          {result.data.items.length ? <ul className="lookup-results">
            {result.data.items.map(item => (
              <li key={item.Id}><Button block onClick={() => select(item.Id)}>
                <span>{item.Name}</span>{describe && <small>{describe(item)}</small>}
              </Button></li>
            ))}
          </ul> : <p role="status">{t.emptyLookup}</p>}
          <Pagination {...result.data} onPage={setSkip} />
        </>
      ) : <ReadState pending={result.isPending || result.fetchStatus !== 'idle'}
        error={result.error} retry={() => void result.refetch()} />}
    </>
  )
}
