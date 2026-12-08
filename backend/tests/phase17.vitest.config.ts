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
    include: [
      'backend/tests/security/{phase0_*,phase1_member_onboarding,phase2_member_fees,phase3_gym_exports,phase4_member_plans,phase6_platform_administration}.security.test.ts',
      'backend/tests/security/{phase17_*,phase16e4b_signup_migration}.security.test.ts',
    ],
  },
});
