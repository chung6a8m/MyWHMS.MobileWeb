import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App'
import { configureMobileRendering } from './app/antd-render'
import { createAppRouter } from './app/router'
import './app/app.css'

async function mount() {
  configureMobileRendering()
  const demo = import.meta.env.VITE_API_MODE === 'mock'
    ? (await import('./mocks/gateway')).createMockGateway()
    : undefined
  const container = document.getElementById('root')
  if (!container) throw new Error('Missing app root')
  createRoot(container).render(<StrictMode><App router={createAppRouter()} {...demo} /></StrictMode>)
}

void mount()
