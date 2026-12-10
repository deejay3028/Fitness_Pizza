import { configDefaults, defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  server: {
    proxy: { '/api': process.env.API_PROXY_TARGET || 'http://localhost:3030' }
  },
  test: {
    exclude: [...configDefaults.exclude, '**/*.integration.test.ts', 'frontend/tests/browser/**', 'dist-api/**', '.tools/**'],
    coverage: {
      provider: 'v8',
      include: ['shared/**/*.ts', 'backend/src/**/*.ts', 'frontend/src/**/*.{ts,vue}'],
      reporter: ['text', 'html', 'lcov'],
      thresholds: { statements: 75, branches: 75, functions: 75, lines: 75 }
    }
  }
})
