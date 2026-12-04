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
        lines: 80,
        statements: 80,
        functions: 80,
        branches: 75,
        'src/shared/**': { lines: 95, statements: 95, functions: 95, branches: 90 },
        'src/server/**': { lines: 85, statements: 85, functions: 85, branches: 75 },
      },
    },
  },
});
