import compat from 'eslint-plugin-compat';
import globals from 'globals';

export default [
  {
    files: ['src/**/*.js'],
    ...compat.configs['flat/recommended'],
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
      globals: { ...globals.browser },
    },
    rules: {
      ...compat.configs['flat/recommended'].rules,
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-undef': 'error',
      eqeqeq: ['error', 'always', { null: 'ignore' }],
    },
  },
  {
    files: ['src/core/**/*.js'],
    languageOptions: { globals: {} },
  },
  {
    files: ['tools/**/*.mjs', 'tools/**/*.js'],
    languageOptions: { ecmaVersion: 2022, sourceType: 'module', globals: { ...globals.node } },
  },
  {
    files: ['sw.js'],
    languageOptions: { ecmaVersion: 2020, sourceType: 'script', globals: { ...globals.serviceworker } },
  },
];
