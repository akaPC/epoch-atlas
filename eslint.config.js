import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import jsxA11y from 'eslint-plugin-jsx-a11y';

export default tseslint.config(
  { ignores: ['dist', 'dist-ssr', 'dev-dist', 'node_modules', 'playwright-report', 'test-results', '.lighthouseci', 'docs', 'src/data/generated'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2022,
      globals: { ...globals.browser, ...globals.node, __BUILD_HASH__: 'readonly', __BUILD_TIME__: 'readonly' },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
      'jsx-a11y': jsxA11y,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      ...jsxA11y.configs.recommended.rules,
      'react-refresh/only-export-components': 'off',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    // The client must not pull the full dataset or the validation library into its bundle.
    // Lists and links read src/data/meta.ts; full records load through src/data/load.ts.
    files: ['src/app/**', 'src/components/**', 'src/lib/**', 'src/pages/**', 'src/main.tsx'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          paths: [
            { name: '@/data', message: 'Use @/data/meta and @/data/load in client code.' },
            { name: '@/data/index', message: 'Use @/data/meta and @/data/load in client code.' },
            { name: '@/data/derive', message: 'Build-time only.' },
            { name: '@/data/schema', message: 'Import runtime values from @/data/constants; the schema is types only here.', allowTypeImports: true },
          ],
        },
      ],
    },
  },
  {
    files: ['*.config.{js,ts}', '*.cjs', 'scripts/**/*.ts', 'tests/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    rules: { '@typescript-eslint/no-require-imports': 'off' },
  },
);
