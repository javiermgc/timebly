import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    env: { TZ: 'Europe/Madrid' },
    include: ['src/**/*.test.{ts,tsx}', 'tests/server/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['./tests/setup.ts'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/**/*.d.ts',
        'src/shared/test-utils.ts',
        // Bootstrap only: mounts React / starts the process (covered by e2e and the Docker smoke test).
        'src/client/main.tsx',
        'src/server/index.ts',
      ],
      reporter: ['text-summary', 'html', 'json-summary', 'json', 'lcov'],
      reportOnFailure: true,
      thresholds: {
        // Phase A: current baseline, so coverage can only go up. Target: 80/80/80/75.
        lines: 51,
        statements: 49,
        functions: 45,
        branches: 41,
        'src/shared/**': { lines: 95, statements: 95, functions: 95, branches: 90 },
        'src/server/**': { lines: 85, statements: 85, functions: 85, branches: 75 },
      },
    },
  },
});
