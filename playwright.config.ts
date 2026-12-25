import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 45_000,
  use: { baseURL: 'http://localhost:8189', channel: process.env.PW_CHANNEL || 'chromium', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 1100 } } }],
  webServer: {
    command: 'npx expo start --web --localhost --port 8189',
    env: { CI: '1', EXPO_OFFLINE: '1' },
    url: 'http://localhost:8189',
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
