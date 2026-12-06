import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { expect, test } from 'vitest';

const packageRoot = path.resolve(import.meta.dirname, '../../..');
const require = createRequire(path.join(packageRoot, 'package.json'));

test('pdf-viewer uses the legacy pdfjs-dist worker and opts out of Suspense', () => {
  const viewerSource = readFileSync(
    path.join(import.meta.dirname, 'pdf-viewer.tsx'),
    'utf-8'
  );

  expect(viewerSource).toContain('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
  expect(viewerSource).toContain('suspense={false}');
});

test('next.config.mjs aliases pdfjs-dist to legacy builds and syncs viewer assets', async () => {
  const { default: nextConfig } = await import(
    path.join(packageRoot, 'next.config.mjs')
  );

  expect(nextConfig.turbopack?.resolveAlias).toMatchObject({
    'pdfjs-dist': 'pdfjs-dist/legacy/build/pdf.mjs',
    'pdfjs-dist/web/pdf_viewer.mjs': 'pdfjs-dist/legacy/web/pdf_viewer.mjs',
  });

  const webpackConfig = nextConfig.webpack?.(
    { context: packageRoot, resolve: { alias: {} } },
    { dir: packageRoot }
  );

  expect(webpackConfig?.resolve?.alias).toMatchObject({
    'pdfjs-dist$': 'pdfjs-dist/legacy/build/pdf.mjs',
    'pdfjs-dist/web/pdf_viewer.mjs$': 'pdfjs-dist/legacy/web/pdf_viewer.mjs',
  });

  const pdfjsRoot = path.dirname(require.resolve('pdfjs-dist/package.json'));

  for (const relativePath of [
    'legacy/build/pdf.mjs',
    'legacy/build/pdf.worker.min.mjs',
    'legacy/web/pdf_viewer.mjs',
  ]) {
    expect(existsSync(path.join(pdfjsRoot, relativePath))).toBe(true);
  }

  expect(
    existsSync(path.join(packageRoot, 'public/cmaps/78-EUC-H.bcmap'))
  ).toBe(true);
  expect(
    existsSync(path.join(packageRoot, 'public/standard_fonts/FoxitSerif.pfb'))
  ).toBe(true);
});
