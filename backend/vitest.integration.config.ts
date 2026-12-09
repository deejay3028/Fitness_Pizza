import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['backend/tests/**/*.integration.test.ts'] }
})
