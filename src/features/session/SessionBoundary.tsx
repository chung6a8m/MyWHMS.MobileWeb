import { Button, SpinLoading } from 'antd-mobile'
import type { ReactNode } from 'react'
import { useMobile, useSession } from '../../app/gateway-context'
import { useMessages } from '../../shared/i18n/messages'

export function SessionBoundary({ children }: { children: ReactNode }) {
  const { scenario, session } = useMobile()
  const { status, context, blockedReason, generation } = useSession()
  const t = useMessages()
  if (context && status === 'ready') return <div key={generation}>{children}</div>
  if (status === 'checking' || status === 'reauthenticating') {
    return <div className="state-card" role="status"><SpinLoading />{t.loading}</div>
  }
  const headings = {
    NotLoggedIn: t.expired, AccountChanged: t.changed, AccountInactive: t.inactive,
    AccessRevoked: t.forbidden, WarehouseScopeDenied: t.scope, ContractMismatch: t.mismatch,
  }
  return (
    <section className="state-card" role="status">
      <h1>{blockedReason ? headings[blockedReason] : scenario ? t.connectionError : t.unavailable}</h1>
      {!scenario && <p>{t.unavailableHelp}</p>}
      {scenario && blockedReason === 'NotLoggedIn' && (
        <Button color="primary" onClick={() => {
          scenario.setContext('ready')
          void session.refresh({ reauthenticate: true })
        }}>{t.reauth}</Button>
      )}
    </section>
  )
}
