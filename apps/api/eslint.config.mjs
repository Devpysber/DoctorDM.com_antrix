import base from '@doctordm/config/eslint';

export default [
  ...base,
  { files: ['**/*.js'], rules: { '@typescript-eslint/no-require-imports': 'off' } },
];
