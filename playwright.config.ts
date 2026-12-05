import { defineConfig } from '@playwright/test';

export default defineConfig({
  projects: [
    { name: 'development', testDir: './tests/e2e', use: { baseURL: 'http://127.0.0.1:4179' } },
    { name: 'production', testDir: './tests/production', use: { baseURL: 'http://127.0.0.1:4180' } },
  ],
  webServer: [
    {
      command: 'npm run dev -- --host 127.0.0.1 --port 4179 --strictPort',
      url: 'http://127.0.0.1:4179',
      timeout: 30_000,
    },
    {
      command: 'npm run build && node tests/production/versioned-preview.mjs',
      url: 'http://127.0.0.1:4180',
      timeout: 30_000,
    },
  ],
});
