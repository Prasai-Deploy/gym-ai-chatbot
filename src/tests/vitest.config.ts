import { defineConfig } from 'vitest/config';

export default defineConfig({
  envDir: false,
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['src/tests/**/*.test.{ts,tsx}'],
    maxWorkers: 1,
    fileParallelism: false,
    setupFiles: ['src/tests/setup.ts'],
  },
});
