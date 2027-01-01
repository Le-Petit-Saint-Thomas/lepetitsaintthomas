// Which applications a merge to main releases: the deployable projects Nx
// says the commit affects (its own files, the packages it imports, the
// lockfile), or the affected Cloudflare Workers when their Alchemy stack
// changed. CI's `plan` job runs it and builds its release matrix from the
// answer.
//
//   bun scripts/release-plan.ts <base> <head>
//
// A base that is all zeroes (a branch's first push) or missing releases
// everything: there is nothing to compare with.

export interface CloudflareWorkerRelease {
  readonly app: string;
  /** The GitHub environment holding the Cloudflare deployment secrets. */
  readonly environment: string;
  /** Health endpoint verified after deploy (`200 OK` or `200 {"ok":true}`). */
  readonly healthUrl: string;
  /** The Nx project. */
  readonly project: string;
  /** The Alchemy stack file relative to `packages/lpst-infra`. */
  readonly stack: string;
  readonly target: 'cloudflare-workers';
  /** Canonical public entry URL checked after deploy. */
  readonly url: string;
  /** Deterministic Cloudflare Worker script name used for version snapshots & rollbacks. */
  readonly workerName: string;
}

export type Release = CloudflareWorkerRelease;

const WORKERS_SHARED_STACK = 'packages/lpst-infra/src/workers.stack.ts';

// All four applications deploy to Cloudflare Workers via Alchemy
// (`@alchemy.run/cloudflare`), with `lpst-server` (API + D1 migrations) first
// so the web apps never call endpoints or schemas that are not live yet.
// GitHub environment names are kept stable so repository secrets remain wired.
export const RELEASES: readonly Release[] = [
  {
    app: 'lpst-server',
    environment: 'backend',
    healthUrl: 'https://api.lepetitsaintthomas.com/menu/public',
    project: 'lpst-server',
    stack: 'src/api.stack.ts',
    target: 'cloudflare-workers',
    url: 'https://api.lepetitsaintthomas.com/health',
    workerName: 'lpst-api-prod',
  },
  {
    app: 'lpst-restaurant',
    environment: 'website-restaurant',
    healthUrl: 'https://lepetitsaintthomas.com/api/health',
    project: 'lpst-restaurant',
    stack: 'src/restaurant.stack.ts',
    target: 'cloudflare-workers',
    url: 'https://lepetitsaintthomas.com/',
    workerName: 'lpst-restaurant-prod',
  },
  {
    app: 'lpst-admin',
    environment: 'website-admin',
    healthUrl: 'https://admin.lepetitsaintthomas.com/api/health',
    project: 'lpst-admin',
    stack: 'src/admin.stack.ts',
    target: 'cloudflare-workers',
    url: 'https://admin.lepetitsaintthomas.com/',
    workerName: 'lpst-admin-prod',
  },
  {
    app: 'lpst-housing',
    environment: 'website-housing',
    healthUrl: 'https://leclosdupetitsaintthomas.com/api/health',
    project: 'lpst-housing',
    stack: 'src/housing.stack.ts',
    target: 'cloudflare-workers',
    url: 'https://leclosdupetitsaintthomas.com/',
    workerName: 'lpst-housing-prod',
  },
];

/** The releases a change calls for, in the order they are deployed. */
export const planReleases = (
  affectedProjects: readonly string[],
  changedFiles: readonly string[]
): readonly Release[] => {
  const sharedWorkersStackChanged = changedFiles.includes(WORKERS_SHARED_STACK);

  return RELEASES.filter(
    (release) =>
      affectedProjects.includes(release.project) ||
      sharedWorkersStackChanged ||
      changedFiles.includes(`packages/lpst-infra/${release.stack}`)
  );
};

const run = (command: string[]): string => {
  const { exitCode, stderr, stdout } = Bun.spawnSync(command, {
    stderr: 'pipe',
    stdout: 'pipe',
  });

  if (exitCode !== 0) {
    throw new Error(`${command.join(' ')} failed:\n${stderr.toString()}`);
  }

  return stdout.toString();
};

const isString = (value: unknown): value is string => typeof value === 'string';

const parseStringArray = (raw: string): string[] => {
  const parsed: unknown = JSON.parse(raw);

  return Array.isArray(parsed) ? parsed.filter(isString) : [];
};

if (import.meta.main) {
  const [base = '', head = 'HEAD'] = process.argv.slice(2);
  const comparable = /^[0-9a-f]{40}$/u.test(base) && !/^0+$/u.test(base);

  const releases = comparable
    ? planReleases(
        parseStringArray(
          run([
            'node_modules/.bin/nx',
            'show',
            'projects',
            '--affected',
            `--base=${base}`,
            `--head=${head}`,
            '--json',
          ])
        ),
        run([
          'git',
          '-c',
          'core.quotePath=false',
          'diff',
          '--name-only',
          '-z',
          base,
          head,
        ])
          .split('\0')
          .filter(Boolean)
      )
    : RELEASES;

  const output = process.env['GITHUB_OUTPUT'];

  const lines = [
    `releases=${JSON.stringify(releases)}`,
    `any=${releases.length > 0}`,
    `names=${releases.map((release) => release.project).join(', ')}`,
  ];

  if (output === undefined || output === '') {
    process.stdout.write(`${lines.join('\n')}\n`);
  } else {
    const existing = (await Bun.file(output).exists())
      ? await Bun.file(output).text()
      : '';

    await Bun.write(output, `${existing}${lines.join('\n')}\n`);
  }
}
