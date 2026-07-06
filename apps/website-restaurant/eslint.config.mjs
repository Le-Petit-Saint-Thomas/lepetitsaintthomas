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
      // New in eslint-plugin-react-hooks v6 (bundled with Next 16). Flags
      // pre-existing "sync state from data in an effect" patterns. Kept as a
      // warning during the upgrade rather than refactoring runtime behavior.
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
];

export default eslintConfig;
