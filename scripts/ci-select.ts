// Determines which CI jobs and test targets a diff can reach.
//
// Rule 1: The full suite ALWAYS runs on `main`, `merge_group`, `workflow_dispatch`,
// or whenever any global workspace/CI input changes. Selection only narrows PR feedback.
//
// Usage:
//   bun scripts/ci-select.ts [--full] [--base <sha>] [--head <sha>]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';

export interface ImageTarget {
  readonly app: string;
  readonly dockerfile: string;
  readonly name: string;
}

export interface Selection {
  readonly buildApps: readonly string[];
  readonly full: boolean;
  readonly imageTargets: readonly ImageTarget[];
  readonly reason: string;
  readonly runInfra: boolean;
  readonly runServer: boolean;
  readonly unitRoots: readonly string[];
}

/**
 * Every path or prefix that invalidates selection and forces the full suite.
 * Keep this list conservative: any shared toolchain, lockfile, type shim,
 * workflow, or selection script change reruns everything.
 */
export const GLOBAL_INPUTS: readonly string[] = [
  'package.json',
  'bun.lock',
  '.bun-version',
  'tsconfig.base.json',
  'nx.json',
  'oxlint.config.ts',
  'oxlint/',
  '.oxfmtrc.json',
  'types/',
  '.github/workflows/ci.yml',
  '.github/actions/',
  'scripts/ci-select.ts',
  'scripts/check-no-suppressions.ts',
  'scripts/run-unit-shards.ts',
  'scripts/run-checks.ts',
  'scripts/verify-shards.ts',
  'scripts/check-budget.ts',
  'scripts/release-plan.ts',
  'scripts/tsconfig.json',
];

export const ALL_BUILD_APPS = [
  'lpst-restaurant',
  'lpst-admin',
  'lpst-housing',
] as const;

// Only the API backend builds a Docker image; all three web applications
// (`lpst-restaurant`, `lpst-admin`, `lpst-housing`) deploy to Cloudflare Workers via Alchemy.
export const ALL_IMAGE_TARGETS: readonly ImageTarget[] = [
  { app: '', dockerfile: 'server.Dockerfile', name: 'lpst-server' },
];

export const ALL_UNIT_ROOTS = {
  'lpst-admin': 'packages/lpst-admin/src',
  'lpst-automation': 'packages/lpst-automation/make',
  'lpst-emails': 'packages/lpst-emails/src',
  'lpst-housing': 'packages/lpst-housing/src',
  'lpst-restaurant': 'packages/lpst-restaurant/src',
  'lpst-web-server': 'packages/lpst-web-server/src',
  scripts: 'scripts',
} as const satisfies Record<string, string>;

interface PackageManifest {
  readonly dependencies?: Record<string, string>;
  readonly devDependencies?: Record<string, string>;
  readonly name?: string;
}

const isString = (value: unknown): value is string => typeof value === 'string';

const isStringMap = (value: unknown): value is Record<string, string> =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  Object.values(value).every(isString);

const isObject = (value: unknown): value is object =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const parsePackageManifest = (raw: string): PackageManifest => {
  const parsed: unknown = JSON.parse(raw);

  if (!isObject(parsed)) {
    return {};
  }

  return {
    dependencies:
      'dependencies' in parsed && isStringMap(parsed.dependencies)
        ? parsed.dependencies
        : undefined,
    devDependencies:
      'devDependencies' in parsed && isStringMap(parsed.devDependencies)
        ? parsed.devDependencies
        : undefined,
    name: 'name' in parsed && isString(parsed.name) ? parsed.name : undefined,
  };
};

/** Reads workspace:* reverse dependencies from packages/<name>/package.json. */
export const loadReverseWorkspaceDeps = (
  repoRoot: string
): Map<string, Set<string>> => {
  const packagesDir = path.join(repoRoot, 'packages');
  const reverse = new Map<string, Set<string>>();

  for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) {
      continue;
    }

    const manifestPath = path.join(packagesDir, entry.name, 'package.json');

    if (!existsSync(manifestPath)) {
      continue;
    }

    const manifest = parsePackageManifest(readFileSync(manifestPath, 'utf-8'));

    const pkgName = manifest.name ?? entry.name;

    const allDeps = {
      ...manifest.dependencies,
      ...manifest.devDependencies,
    };

    for (const [dep, version] of Object.entries(allDeps)) {
      if (!version.startsWith('workspace:')) {
        continue;
      }

      const dependents = reverse.get(dep) ?? new Set<string>();

      dependents.add(pkgName);
      reverse.set(dep, dependents);
    }
  }

  return reverse;
};

const expandDependents = (
  direct: ReadonlySet<string>,
  reverseDeps: ReadonlyMap<string, ReadonlySet<string>>
): Set<string> => {
  const affected = new Set(direct);
  const queue = [...direct];

  while (queue.length > 0) {
    const current = queue.pop();

    if (current === undefined) {
      continue;
    }

    for (const dependent of reverseDeps.get(current) ?? []) {
      if (!affected.has(dependent)) {
        affected.add(dependent);
        queue.push(dependent);
      }
    }
  }

  return affected;
};

const isGlobalInput = (file: string): boolean =>
  GLOBAL_INPUTS.some((entry) =>
    entry.endsWith('/') ? file.startsWith(entry) : file === entry
  );

const fullSelection = (reason: string): Selection => ({
  buildApps: [...ALL_BUILD_APPS],
  full: true,
  imageTargets: [...ALL_IMAGE_TARGETS],
  reason,
  runInfra: true,
  runServer: true,
  unitRoots: Object.values(ALL_UNIT_ROOTS),
});

interface DiffSignals {
  readonly directPackages: ReadonlySet<string>;
  readonly touchedDevCompose: boolean;
  readonly touchedDockerignore: boolean;
  readonly touchedScripts: boolean;
  readonly touchedServerDockerfile: boolean;
  readonly touchedWorkflowsOrScripts: boolean;
}

const normalizeFiles = (changedFiles: readonly string[]): string[] => {
  const normalized: string[] = [];

  for (const file of changedFiles) {
    const clean = file.trim().replaceAll('\\', '/');

    if (clean.length > 0) {
      normalized.push(clean);
    }
  }

  return normalized;
};

const scanDiffSignals = (files: readonly string[]): DiffSignals => {
  const directPackages = new Set<string>();
  let touchedScripts = false;
  let touchedServerDockerfile = false;
  let touchedDockerignore = false;
  let touchedDevCompose = false;
  let touchedWorkflowsOrScripts = false;

  for (const file of files) {
    if (file.startsWith('packages/')) {
      const [, pkg] = file.split('/');

      if (pkg !== undefined) {
        directPackages.add(pkg);
      }
    }

    // lpst-emails/src/images.test.ts validates email image references against
    // the public assets served by lpst-restaurant and lpst-housing.
    if (
      file.startsWith('packages/lpst-restaurant/public/') ||
      file.startsWith('packages/lpst-housing/public/')
    ) {
      directPackages.add('lpst-emails');
    }

    if (file.startsWith('scripts/')) {
      touchedScripts = true;
    }

    if (file === 'packages/lpst-infra/docker/server.Dockerfile') {
      touchedServerDockerfile = true;
    }

    if (file === '.dockerignore') {
      touchedDockerignore = true;
    }

    if (file === 'packages/lpst-infra/docker/compose.dev.yaml') {
      touchedDevCompose = true;
    }

    if (
      file.startsWith('.github/workflows/') ||
      file.startsWith('.github/scripts/')
    ) {
      touchedWorkflowsOrScripts = true;
    }
  }

  return {
    directPackages,
    touchedDevCompose,
    touchedDockerignore,
    touchedScripts,
    touchedServerDockerfile,
    touchedWorkflowsOrScripts,
  };
};

export const selectTargets = (
  changedFiles: readonly string[],
  reverseDeps: ReadonlyMap<string, ReadonlySet<string>>,
  forceFull: boolean
): Selection => {
  if (forceFull) {
    return fullSelection(
      'full run requested (main, merge_group, or manual dispatch)'
    );
  }

  const normalized = normalizeFiles(changedFiles);

  if (normalized.length === 0) {
    return fullSelection('no diff available — falling back to full suite');
  }

  const globalHit = normalized.find(isGlobalInput);

  if (globalHit !== undefined) {
    return fullSelection(`global input changed: ${globalHit}`);
  }

  const signals = scanDiffSignals(normalized);
  const affected = expandDependents(signals.directPackages, reverseDeps);
  const buildApps = ALL_BUILD_APPS.filter((app) => affected.has(app));

  const imageTargets = ALL_IMAGE_TARGETS.filter(
    (target) =>
      signals.touchedDockerignore ||
      affected.has(target.name) ||
      signals.touchedServerDockerfile
  );

  const runServer = affected.has('lpst-server') || signals.touchedDevCompose;

  const runInfra =
    affected.has('lpst-infra') || signals.touchedWorkflowsOrScripts;

  const unitRoots: string[] = [];

  for (const [key, root] of Object.entries(ALL_UNIT_ROOTS)) {
    if (key === 'scripts' ? signals.touchedScripts : affected.has(key)) {
      unitRoots.push(root);
    }
  }

  return {
    buildApps,
    full: false,
    imageTargets,
    reason: `diff touched ${normalized.length} file(s); affected packages: ${[...affected].toSorted().join(', ') || 'none'}`,
    runInfra,
    runServer,
    unitRoots,
  };
};

const gitChangedFiles = (base: string, head: string): string[] | undefined => {
  if (!/^[0-9a-f]{40}$/u.test(base) || /^0+$/u.test(base)) {
    return undefined;
  }

  const diff = Bun.spawnSync(
    ['git', 'diff', '--name-only', `${base}...${head}`],
    {
      stderr: 'pipe',
      stdout: 'pipe',
    }
  );

  if (diff.exitCode === 0) {
    return diff.stdout.toString().split('\n').filter(Boolean);
  }

  const fallback = Bun.spawnSync(['git', 'diff', '--name-only', base, head], {
    stderr: 'pipe',
    stdout: 'pipe',
  });

  if (fallback.exitCode === 0) {
    return fallback.stdout.toString().split('\n').filter(Boolean);
  }

  return undefined;
};

if (import.meta.main) {
  const args = process.argv.slice(2);
  const forceFull = args.includes('--full');
  const baseIdx = args.indexOf('--base');
  const headIdx = args.indexOf('--head');
  const base = baseIdx === -1 ? '' : (args[baseIdx + 1] ?? '');
  const head = headIdx === -1 ? 'HEAD' : (args[headIdx + 1] ?? 'HEAD');

  const repoRoot = path.join(import.meta.dirname, '..');
  const reverseDeps = loadReverseWorkspaceDeps(repoRoot);
  const changed = forceFull ? [] : gitChangedFiles(base, head);

  const selection = selectTargets(
    changed ?? [],
    reverseDeps,
    forceFull || changed === undefined
  );

  const lines = [
    `full=${selection.full}`,
    `reason=${selection.reason}`,
    `has_build=${selection.buildApps.length > 0}`,
    `build_apps=${JSON.stringify(selection.buildApps)}`,
    `has_images=${selection.imageTargets.length > 0}`,
    `image_targets=${JSON.stringify(selection.imageTargets)}`,
    `run_server=${selection.runServer}`,
    `run_infra=${selection.runInfra}`,
    `has_unit=${selection.unitRoots.length > 0}`,
    `unit_roots=${JSON.stringify(selection.unitRoots)}`,
  ];

  const output = process.env['GITHUB_OUTPUT'];

  if (output !== undefined && output !== '') {
    const existing = (await Bun.file(output).exists())
      ? await Bun.file(output).text()
      : '';

    await Bun.write(output, `${existing}${lines.join('\n')}\n`);
  }

  process.stdout.write(`${lines.join('\n')}\n`);
}
