// Mirrors the Next.js apps' lint setup (eslint-config-next works fine on
// plain React/TS lib code; the Next-specific rules simply never fire).
import eslintConfigPrettier from 'eslint-config-prettier';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const eslintConfig = [
  {
    ignores: ['node_modules/**'],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  eslintConfigPrettier,
  {
    rules: {
      // Lib code has no pages/ directory; the rule only logs a lookup warning.
      '@next/next/no-html-link-for-pages': 'off',
    },
  },
];

export default eslintConfig;
