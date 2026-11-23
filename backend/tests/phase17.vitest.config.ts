import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const configUrl = new URL('../tsconfig.json', import.meta.url);
const { compilerOptions: { paths } } = JSON.parse(readFileSync(configUrl, 'utf8'));
const alias = Object.fromEntries(Object.entries(paths as Record<string, string[]>).map(([name, [target]]) => [
  name.replace('/*', ''), fileURLToPath(new URL(target.replace('/*', ''), configUrl)),
]));

export default defineConfig({
  envDir: false,
  resolve: { alias },
  test: {
    environment: 'node',
    env: { STRIVA_PRODUCT_MODE: 'subscription' },
    setupFiles: ['backend/tests/phase17.setup.ts'],
    include: ['backend/tests/security/{phase17_*,phase18_*,phase16e4b_signup_migration,ai_memory_phase6b,ai_memory,phase6e_e2e_release_gate}.security.test.ts'],
  },
});
