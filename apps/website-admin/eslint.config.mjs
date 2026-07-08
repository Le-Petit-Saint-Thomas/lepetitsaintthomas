import eslintConfigPrettier from 'eslint-config-prettier';
import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const eslintConfig = [
  {
    ignores: ['.next/**', 'out/**', 'node_modules/**', 'next-env.d.ts'],
  },
  ...nextCoreWebVitals,
  ...nextTypescript,
  eslintConfigPrettier,
  {
    rules: {
      // Same stance as website-restaurant: flags the pre-existing "sync state
      // from data in an effect" pattern (announcement editor). Kept as a
      // warning rather than refactoring runtime behavior during extraction.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
];

export default eslintConfig;
