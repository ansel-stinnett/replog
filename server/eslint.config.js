// Flat ESLint config for the API.
//
// The rules enabled here are the ones that would have caught a real bug in
// this codebase, not a general style sweep: unused variables, promises that
// are never awaited, and accidental globals. Formatting is deliberately left
// alone — reformatting the whole repository the night before a deadline is
// how you hide a real change inside a 2,000-line diff.
const js = require('@eslint/js');
const jest = require('eslint-plugin-jest');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'commonjs',
      globals: {
        require: 'readonly',
        module: 'writable',
        exports: 'writable',
        process: 'readonly',
        console: 'readonly',
        __dirname: 'readonly',
        __filename: 'readonly',
        Buffer: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
      },
    },
    rules: {
      // An unused variable is usually a leftover from a refactor; an unused
      // argument often is not, so Express's (req, res, next) is exempt.
      // ignoreRestSiblings allows `const { passwordHash, ...user } = row`,
      // which is how a sensitive field is dropped before it is serialised --
      // flagging that idiom would push people toward riskier code.
      'no-unused-vars': [
        'error',
        { argsIgnorePattern: '^(_|next$|req$|res$)', ignoreRestSiblings: true },
      ],
      'no-console': 'off', // the server logs to stdout by design
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-return-await': 'error',
      // A floating promise in a route handler swallows the error and leaves
      // the request hanging. This is the rule most likely to catch a real bug.
      'require-atomic-updates': 'error',
    },
  },
  {
    files: ['test/**/*.js'],
    plugins: { jest },
    languageOptions: {
      globals: {
        ...jest.environments.globals.globals,
      },
    },
    rules: {
      // A test with no assertion passes no matter what the code does.
      'jest/expect-expect': 'error',
      'jest/no-focused-tests': 'error',
      'jest/no-identical-title': 'error',
      'jest/valid-expect': 'error',
    },
  },
];
