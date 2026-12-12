import { Button } from 'antd-mobile'
import { useMessages } from '../i18n/messages'

export function Pagination({ skip, take, total, onPage }: {
  skip: number; take: number; total: number; onPage: (skip: number) => void
}) {
  const t = useMessages()
  if (total <= take) return null
  return (
    <div className="pagination">
      <Button disabled={skip === 0} onClick={() => onPage(skip - take)}>{t.previous}</Button>
      <span>{t.page} {Math.floor(skip / take) + 1} / {Math.ceil(total / take)}</span>
      <Button disabled={skip + take >= total} onClick={() => onPage(skip + take)}>{t.next}</Button>
    </div>
  )
}
