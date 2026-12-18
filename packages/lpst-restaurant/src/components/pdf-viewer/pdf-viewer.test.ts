import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { expect, test } from 'vitest';

import { getTranslations } from '@/i18n/catalog';

import {
  PDFJS_LEGACY_ALIASES,
  syncPdfJsViewerAssets,
} from '../../../astro.config';

const packageRoot = path.resolve(import.meta.dirname, '../../..');
const require = createRequire(path.join(packageRoot, 'package.json'));

test('pdf-viewer uses the legacy pdfjs-dist worker, opts out of Suspense, and passes localized error props', () => {
  const viewerSource = readFileSync(
    path.join(import.meta.dirname, 'pdf-viewer.tsx'),
    'utf-8'
  );
  const menuViewerSource = readFileSync(
    path.join(import.meta.dirname, '../menu-viewer.tsx'),
    'utf-8'
  );
  const takeawayViewerSource = readFileSync(
    path.join(import.meta.dirname, '../takeaway-viewer.tsx'),
    'utf-8'
  );

  expect(viewerSource).toContain('pdfjs-dist/legacy/build/pdf.worker.min.mjs');
  expect(viewerSource).toContain('suspense={false}');
  expect(viewerSource).toContain('error={errorNode}');
  expect(viewerSource).toContain('noData={errorNode}');
  expect(menuViewerSource).toContain("errorMessage={t('viewer.error')}");
  expect(takeawayViewerSource).toContain(
    "errorMessage={t('viewer.unavailable')}"
  );

  expect(getTranslations('fr', 'menu')('viewer.error')).not.toContain(
    'Failed to load PDF'
  );
  expect(getTranslations('en', 'menu')('viewer.error')).toContain('menus');
  expect(getTranslations('fr', 'takeaway')('viewer.unavailable')).not.toContain(
    'Failed to load PDF'
  );
  expect(getTranslations('en', 'takeaway')('viewer.unavailable')).toContain(
    'takeaway'
  );
});

test('astro.config aliases pdfjs-dist to legacy builds and syncs viewer assets', () => {
  expect(PDFJS_LEGACY_ALIASES).toEqual({
    'pdfjs-dist': 'pdfjs-dist/legacy/build/pdf.mjs',
    'pdfjs-dist/web/pdf_viewer.mjs': 'pdfjs-dist/legacy/web/pdf_viewer.mjs',
  });

  syncPdfJsViewerAssets(packageRoot);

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
