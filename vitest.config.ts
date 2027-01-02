import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    // csrfGuard needs a known origin. WHY here and not in .env.test: that file is not in git.
    env: { ALLOWED_ORIGINS: 'https://app.example.com' },
    globalSetup: ['./tests/setup/globalSetup.ts'],
    // Automatically clean up after each test to ensure isolation
    clearMocks: true,
    restoreMocks: true,
    // Ensure tests run sequentially to avoid database conflicts
    pool: 'threads',
    poolOptions: {
      threads: {
        singleThread: true
      }
    }
  },
  plugins: [],
})
