import { useId, useRef } from 'react'
import type { ReactNode } from 'react'
import { Button, Popup } from 'antd-mobile'
import { useMessages } from '../i18n/messages'

export function Panel({ title, visible, onClose, children }: {
  title: string; visible: boolean; onClose: () => void; children: ReactNode
}) {
  const id = useId()
  const region = useRef<HTMLDivElement>(null)
  const t = useMessages()
  return (
    <Popup visible={visible} onMaskClick={onClose} destroyOnClose afterShow={() => {
      const initial = region.current?.querySelector<HTMLElement>('[data-panel-focus], input[data-initial-focus]')
      const focusTarget = initial ?? region.current
      focusTarget?.focus()
    }} bodyClassName="sheet">
      <div className="sheet-content" ref={region} role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            onClose()
          }
          if (event.key !== 'Tab') return
          const targets = region.current?.querySelectorAll<HTMLElement>('input:not(:disabled), button:not(:disabled), a[href], select:not(:disabled)')
          const first = targets?.[0]
          const last = targets?.[targets.length - 1]
          if (first && last && ((event.shiftKey && document.activeElement === first) ||
            (!event.shiftKey && document.activeElement === last))) {
            event.preventDefault()
            if (event.shiftKey) last.focus()
            else first.focus()
          }
        }}>
        <div className="sheet-header">
          <h2 id={id}>{title}</h2>
          <Button className="close-button" fill="none" aria-label={t.closePanel} onClick={onClose}>×</Button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </Popup>
  )
}
