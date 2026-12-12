import { useEffect, useState } from 'react'
import { useMessages } from '../shared/i18n/messages'

const marker = 'meta[name="mywhms-build"]'

export function ReleaseNotice() {
  const t = useMessages()
  const [changed, setChanged] = useState(false)

  useEffect(() => {
    const loaded = document.querySelector<HTMLMetaElement>(marker)?.content
    if (!loaded || import.meta.env.VITE_API_MODE !== 'live') return
    let request: AbortController | undefined

    async function check() {
      if (document.visibilityState !== 'visible' || request) return
      const controller = new AbortController()
      request = controller
      const timeout = window.setTimeout(() => controller.abort(), 10_000)
      try {
        const response = await fetch(`${import.meta.env.BASE_URL}index.html`, {
          cache: 'no-store', credentials: 'omit', signal: controller.signal,
        })
        if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/html')) return
        const html = new DOMParser().parseFromString(await response.text(), 'text/html')
        const active = html.querySelector<HTMLMetaElement>(marker)?.content
        if (active && !controller.signal.aborted) setChanged(active !== loaded)
      } catch {
        // Keep the tab usable during a network failure or host restart.
      } finally {
        window.clearTimeout(timeout)
        request = undefined
      }
    }

    void check()
    const interval = window.setInterval(check, 60_000)
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    window.addEventListener('pageshow', check)
    return () => {
      request?.abort()
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
      window.removeEventListener('pageshow', check)
    }
  }, [])

  return changed ? <p className="release-notice" role="status">{t.releaseChanged}</p> : null
}
