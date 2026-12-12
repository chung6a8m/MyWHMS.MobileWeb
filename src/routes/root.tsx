import { useState } from 'react'
import { Button, NavBar } from 'antd-mobile'
import type { MockSave } from '../mocks/gateway'
import { Outlet } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { useMobile, useSession } from '../app/gateway-context'
import { useMessages } from '../shared/i18n/messages'
import { SessionBoundary } from '../features/session/SessionBoundary'
import { ReleaseNotice } from '../app/ReleaseNotice'

function DemoControls() {
  const { scenario, session } = useMobile()
  const queryClient = useQueryClient()
  const t = useMessages()
  const [saveMode, setSaveMode] = useState<MockSave>('normal')
  if (!scenario) return null
  const contexts = [
    ['expired', t.expire], ['forbidden', t.revoke], ['scopeDenied', t.revokeScope],
    ['mismatch', t.incompatible], ['ready', t.resetScenario],
  ] as const
  const reads = [['loading', t.slowRead], ['error', t.failedRead]] as const
  const saves = [
    ['unknown', t.loseAck], ['html', t.invalidAck], ['conflict', t.simulateConflict], ['normal', t.normalResponse],
  ] as const
  return (
    <details className="demo-controls">
      <summary>{t.demoScenarios}</summary>
      <p className="demo-retention">{t.demoRetention}</p>
      <div className="demo-actions">
        <Button size="small" onClick={() => {
          scenario.switchAccount()
          setSaveMode('normal')
          void session.refresh({ allowAccountChange: true })
        }}>{t.switchAccount}</Button>
        {contexts.map(([value, label]) => (
          <Button key={value} size="small" onClick={() => {
            scenario.setContext(value)
            if (value === 'ready') {
              scenario.setRead('normal')
              scenario.setSave('normal')
              setSaveMode('normal')
            }
            void session.refresh()
          }}>{label}</Button>
        ))}
        {reads.map(([value, label]) => (
          <Button key={value} size="small" onClick={() => {
            scenario.setRead(value)
            void queryClient.invalidateQueries({ queryKey: ['mobile'] })
          }}>{label}</Button>
        ))}
        <Button size="small" onClick={() => scenario.setRead('normal')}>{t.normalRead}</Button>
        {saves.map(([value, label]) => (
          <Button key={value} size="small" aria-pressed={saveMode === value} onClick={() => {
            scenario.setSave(value)
            setSaveMode(value)
          }}>{label}</Button>
        ))}
      </div>
    </details>
  )
}

export function Root() {
  const { scenario } = useMobile()
  const { context } = useSession()
  const t = useMessages()
  return (
    <>
      <header className="masthead">
        <NavBar back={null} className="nav">
          <span className="wordmark">MyWHMS</span><span className="nav-divider" />{t.sales}
        </NavBar>
      </header>
      <main className="layout">
        <ReleaseNotice />
        {scenario && <aside className="demo-banner"><span>{t.mock}</span><span>{context?.DisplayName}</span></aside>}
        <SessionBoundary><Outlet /></SessionBoundary>
        <DemoControls />
      </main>
    </>
  )
}

export function RouteError() {
  const t = useMessages()
  return <section className="state-card"><h1>{t.genericError}</h1><a href="/m/">{t.back}</a></section>
}

export function RouteNotFound() {
  const t = useMessages()
  return <section className="state-card"><h1>{t.notFound}</h1><a href="/m/">{t.back}</a></section>
}
