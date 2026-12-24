import js from '@eslint/js';
import globals from 'globals';

/** The house rules, enforced: short functions, flat code, early returns, no dead code. */
const HOUSE_RULES = {
  'max-lines-per-function': ['error', { max: 20, skipBlankLines: true, skipComments: true }],
  'max-depth': ['error', 2],
  'max-nested-callbacks': ['error', 2],
  'max-params': ['error', 4],
  complexity: ['error', 8],
  'no-else-return': ['error', { allowElseIf: false }],
  'no-lonely-if': 'error',
  'prefer-const': 'error',
  eqeqeq: 'error'
};

export default [
  js.configs.recommended,
  {
    files: ['src/**/*.js', 'test/**/*.js'],
    languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: { ...globals.browser, ...globals.node } },
    rules: HOUSE_RULES
  },
  { files: ['test/**/*.js'], rules: { 'max-lines-per-function': 'off', 'max-nested-callbacks': 'off' } }
];
