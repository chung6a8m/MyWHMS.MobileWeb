import { useEffect, useState } from 'react'
import { ConfigProvider, Dialog, setDefaultConfig, Toast } from 'antd-mobile'
import enUS from 'antd-mobile/es/locales/en-US'
import viVN from 'antd-mobile/es/locales/vi-VN'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import { LanguageContext } from '../shared/i18n/messages'
import type { messages } from '../shared/i18n/messages'
import { createSessionStore } from '../features/session/session-store'
import { createDraftMemory } from '../features/sales/draft-state'
import { createDraftStorage } from '../features/sales/draft-storage'
import { liveGateway } from '../shared/api/live-gateway'
import type { MobileGateway } from '../shared/api/gateway'
import type { MockScenario } from '../mocks/gateway'
import { GatewayContext } from './gateway-context'
import { createMobileQueryClient } from './query-client'
import type { createAppRouter } from './router'

interface AppProps {
  router: ReturnType<typeof createAppRouter>
  gateway?: MobileGateway
  scenario?: MockScenario
  language?: keyof typeof messages
}

export function App({ router, gateway = liveGateway, scenario, language = 'vi' }: AppProps) {
  const [queryClient] = useState(createMobileQueryClient)
  const [memory] = useState(() => createDraftMemory(
    gateway.mode === 'live' && import.meta.env.VITE_MW03_DRAFT_RECOVERY === 'true' ? createDraftStorage() : undefined,
  ))
  const [session] = useState(() => createSessionStore(gateway, () => {
    Dialog.clear()
    Toast.clear()
    void queryClient.cancelQueries()
    queryClient.removeQueries()
    queryClient.getMutationCache().clear()
  }))
  const locale = language === 'vi' ? viVN : enUS

  useEffect(() => {
    setDefaultConfig({ locale })
    document.documentElement.lang = language
  }, [language, locale])

  useEffect(() => {
    void session.refresh()
    if (gateway.mode !== 'live') return session.cancel
    const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('MyWHMS.Session')
    const refresh = () => { void session.refresh() }
    function onVisibility() {
      if (document.visibilityState === 'visible') refresh()
      else session.suspend()
    }
    function onPageHide(event: PageTransitionEvent) {
      if (event.persisted) session.suspend()
    }
    function onPageShow(event: PageTransitionEvent) {
      if (event.persisted) refresh()
    }
    if (channel) channel.onmessage = event => {
      if (event.data === 'changed') void session.refresh({ supersede: true })
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    window.addEventListener('pageshow', onPageShow)
    window.addEventListener('online', refresh)
    return () => {
      session.cancel()
      channel?.close()
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener('online', refresh)
    }
  }, [gateway.mode, session])

  return (
    <LanguageContext.Provider value={language}>
      <ConfigProvider locale={locale}>
        <QueryClientProvider client={queryClient}>
          <GatewayContext.Provider value={{ gateway, session, scenario, memory }}>
            <RouterProvider router={router} />
          </GatewayContext.Provider>
        </QueryClientProvider>
      </ConfigProvider>
    </LanguageContext.Provider>
  )
}
