import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  timeout: 70000,
  expect: { timeout: 20000 },
  workers: 2,
  use: { baseURL: 'http://127.0.0.1:4192', viewport: { width: 1440, height: 900 } },
  webServer: {
    command: 'npm run preview -- --host 127.0.0.1 --port 4192 --strictPort',
    url: 'http://127.0.0.1:4192',
  },
})
