import { defineConfig } from '@playwright/test'
import demo from './playwright.config'

const origin = 'http://127.0.0.1:4174'
const recovery = process.env.VITE_MW03_DRAFT_RECOVERY === 'true'
export default defineConfig({
  ...demo,
  testIgnore: recovery ? [] : 'mobile-live-durable-draft.spec.ts',
  testMatch: recovery ? 'mobile-live-durable-draft.spec.ts' : 'mobile-live*.spec.ts',
  use: { ...demo.use, baseURL: origin },
  webServer: {
    command: 'npm run dev -- --port 4174',
    url: origin + '/m/',
    reuseExistingServer: false,
  },
})
