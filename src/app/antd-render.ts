import { unstableSetRender } from 'antd-mobile'
import { createRoot } from 'react-dom/client'
import type { Container, Root } from 'react-dom/client'

export function configureMobileRendering() {
  const roots = new WeakMap<Container, Root>()
  unstableSetRender((node, container) => {
    const root = roots.get(container) ?? createRoot(container)
    roots.set(container, root)
    root.render(node)
    return async () => {
      await new Promise(resolve => setTimeout(resolve, 0))
      root.unmount()
      roots.delete(container)
    }
  })
}
