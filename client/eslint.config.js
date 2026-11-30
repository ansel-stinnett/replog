// Flat ESLint config for the React client.
//
// The valuable rules here are the React Hooks ones. A missing dependency in
// a useEffect array is the classic React bug: stale data that only appears
// when a user navigates in a particular order, which manual testing rarely
// catches. The rest is kept minimal on purpose — a formatting sweep the night
// before a deadline hides real changes in a huge diff.
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  { ignores: ['dist/**'] },
  js.configs.recommended,
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.browser },
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    plugins: { react, 'react-hooks': reactHooks },
    rules: {
      ...react.configs.flat.recommended.rules,
      ...react.configs.flat['jsx-runtime'].rules,
      // The two that catch real bugs rather than style.
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      // This project does not use prop-types; the components are internal and
      // the API shapes are covered by server-side tests.
      'react/prop-types': 'off',
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
    },
  },
];
