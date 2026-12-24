import { defineConfig } from 'vitest/config';

// The browser adapters use their own deterministic Web Storage and IndexedDB
// fixtures. The main setup installs different mocks for the rest of the suite.
export default defineConfig({
  test: {
    globals: true,
    environment: 'node',
    include: ['tests/browser/**/*.test.ts'],
    setupFiles: ['./tests/browser/setup.ts'],
    testTimeout: 15000,
    maxWorkers: 2
  }
});
