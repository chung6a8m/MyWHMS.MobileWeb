import { Button, SpinLoading } from 'antd-mobile'
import { GatewayError } from '../api/errors'
import { useMessages } from '../i18n/messages'

export function ReadState({ pending, error, retry }: { pending: boolean; error: unknown; retry: () => void }) {
  const t = useMessages()
  if (pending) return <div className="read-state" role="status"><SpinLoading />{t.loading}</div>
  if (error instanceof GatewayError && error.code === 'WarehouseScopeDenied') return <p role="alert">{t.scope}</p>
  if (error instanceof GatewayError && error.code === 'NotFound') return <p role="alert">{t.notFound}</p>
  if (error instanceof GatewayError && error.code === 'AccessRevoked') return <p role="alert">{t.forbidden}</p>
  return <div className="read-state" role="alert"><span>{t.genericError}</span><Button onClick={retry}>{t.retry}</Button></div>
}
