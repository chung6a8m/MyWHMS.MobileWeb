import { Button, SpinLoading } from 'antd-mobile'
import { useEffect, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { useMobile, useSession } from '../../app/gateway-context'
import { GatewayError } from '../../shared/api/errors'
import type { ErrorCode } from '../../shared/api/errors'
import { useMessages } from '../../shared/i18n/messages'
import { mobileLoginUrl } from './login-url'

export function SessionBoundary({ children }: { children: ReactNode }) {
  const { gateway, scenario, session } = useMobile()
  const { status, context, blockedReason, generation, hasBoundAccount } = useSession()
  const t = useMessages()
  const [loginError, setLoginError] = useState<ErrorCode | null>(null)
  const live = gateway.mode === 'live'
  const loginUrl = live && blockedReason === 'NotLoggedIn' && !hasBoundAccount
    ? mobileLoginUrl(window.location.pathname + window.location.search) : null

  useEffect(() => {
    if (loginUrl) window.location.replace(loginUrl)
  }, [loginUrl])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = new FormData(form)
    const Username = String(fields.get('username') ?? '').trim()
    const Password = String(fields.get('password') ?? '')
    form.reset()
    setLoginError(null)
    if (!Username || !Password) {
      setLoginError('LoginRejected')
      return
    }
    try {
      await session.reauthenticate({ Username, Password })
    } catch (error) {
      setLoginError(error instanceof GatewayError ? error.code : 'ReadUnavailable')
    }
  }

  if (context && status === 'ready') return <div key={generation}>{children}</div>
  if (status === 'checking' || status === 'reauthenticating') {
    return <div className="state-card" role="status"><SpinLoading />{t.loading}</div>
  }
  const headings = {
    NotLoggedIn: t.expired, AccountChanged: t.changed, AccountInactive: t.inactive,
    AccessRevoked: t.forbidden, WarehouseScopeDenied: t.scope, ContractMismatch: t.mismatch,
    AntiforgeryRejected: t.sessionCsrf,
  }
  const loginErrors: Partial<Record<ErrorCode, string>> = {
    LoginRejected: t.loginRejected, RateLimited: t.loginThrottled, AccountChanged: t.loginWrongAccount,
    AntiforgeryRejected: t.sessionCsrf, ContractMismatch: t.mismatch,
  }
  const recover = live && hasBoundAccount && (blockedReason === 'NotLoggedIn' || blockedReason === 'AccountChanged')
  return (
    <section className="state-card">
      <h1>{loginUrl ? t.signIn : blockedReason ? headings[blockedReason] : scenario ? t.connectionError : t.unavailable}</h1>
      {live && !blockedReason && <p>{t.unavailableHelp}</p>}
      {loginUrl && <a className="primary-link" href={loginUrl}>{t.signIn}</a>}
      {recover && (
        <form className="session-login" onSubmit={event => void signIn(event)}>
          <p>{t.reauthHelp}</p>
          <label>{t.username}<input name="username" autoComplete="username" required /></label>
          <label>{t.password}<input name="password" type="password" autoComplete="current-password" required /></label>
          {loginError && <p role="alert">{loginErrors[loginError] ?? t.connectionError}</p>}
          <Button type="submit" color="primary">{t.signIn}</Button>
        </form>
      )}
      {live && !loginUrl && blockedReason !== 'NotLoggedIn' && (
        <Button onClick={() => {
          setLoginError(null)
          void session.refresh({ allowAccountChange: blockedReason === 'AccountChanged' })
        }}>{blockedReason === 'AccountChanged' ? t.useCurrentAccount : t.retry}</Button>
      )}
      {scenario && blockedReason === 'NotLoggedIn' && (
        <Button color="primary" onClick={() => {
          scenario.setContext('ready')
          void session.refresh({ reauthenticate: true })
        }}>{t.reauth}</Button>
      )}
    </section>
  )
}
