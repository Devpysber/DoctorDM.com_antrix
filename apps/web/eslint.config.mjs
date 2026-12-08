import base from '@doctordm/config/eslint';
import globals from 'globals';

export default [
  ...base,
  { ignores: ['.next/**', 'next-env.d.ts'] },
  { languageOptions: { globals: { ...globals.browser } } },
];
