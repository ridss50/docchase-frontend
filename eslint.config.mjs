import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['**/dist/**', '**/.next*/**', '**/node_modules/**', '**/next-env.d.ts', '**/test-results/**', 'playwright-report/**', 'e2e-logs/**'] },
  js.configs.recommended, ...ts.configs.recommended,
  { languageOptions: { globals: { ...globals.node } }, rules: {
    '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }], '@typescript-eslint/no-explicit-any': 'error', eqeqeq: ['error', 'always'], 'no-console': 'off',
  } },
  { files: ['**/*.{js,cjs}'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node, ...globals.jest } }, rules: { '@typescript-eslint/no-require-imports': 'off' } },
  { files: ['src/**/*.{ts,tsx}', 'tests/**/*.{ts,tsx}'], plugins: { 'react-hooks': hooks }, languageOptions: { globals: { ...globals.browser } }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' }, linterOptions: { reportUnusedDisableDirectives: 'off' } },
  { files: ['tests/**'], rules: { '@typescript-eslint/no-empty-function': 'off' } },
);
