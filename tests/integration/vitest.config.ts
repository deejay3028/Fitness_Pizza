// Selects the PostgreSQL integration suite for the dedicated Vitest command.
import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: { include: ['tests/integration/**/*.integration.test.ts'] }
})
