import javascript from '@eslint/js';
import typescript from '@typescript-eslint/eslint-plugin';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default defineConfig({
  files: ['**/*.ts'],
  extends: [javascript.configs.recommended, typescript.configs['flat/recommended'], prettier],
  languageOptions: {
    ecmaVersion: 2022,
    globals: { ...globals.es2022, ...globals.node },
  },
  rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    '@typescript-eslint/no-explicit-any': 'warn',
  },
});
