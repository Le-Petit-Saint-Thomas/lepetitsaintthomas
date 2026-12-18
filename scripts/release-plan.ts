// Which applications a merge to main releases: the deployable projects Nx
// says the commit affects (its own files, the packages it imports, the
// lockfile), or the affected deployable targets when their Dockerfile or
// Alchemy Cloudflare Workers stack changed. CI's `plan` job runs it and builds
// its release matrix from the answer.
//
//   bun scripts/release-plan.ts <base> <head>
//
// A base that is all zeroes (a branch's first push) or missing releases
// everything: there is nothing to compare with.

export interface DockerRelease {
  /** Always empty for `lpst-server` (built from `server.Dockerfile`). */
  readonly app: string;
  readonly dockerfile: string;
  /** The GitHub environment holding the deployment's secrets. */
  readonly environment: string;
  /** Public health endpoint verified after deploy (must return 200). */
  readonly healthUrl: string;
  /** The image's Docker Hub repository. */
  readonly image: string;
  /** The Nx project. */
  readonly project: string;
  /** The service's name in the host's compose file. */
  readonly service: string;
  readonly stack: '';
  readonly target: 'docker';
  /** Answers 200 once the release is live. */
  readonly url: string;
  readonly workerName: '';
}

export interface CloudflareWorkerRelease {
  readonly app: string;
  readonly dockerfile: '';
  /** The GitHub environment holding the Cloudflare deployment secrets. */
  readonly environment: string;
  /** Worker JSON health endpoint (`/api/health`) verified after deploy. */
  readonly healthUrl: string;
  readonly image: '';
  /** The Nx project. */
  readonly project: string;
  readonly service: '';
  /** The Alchemy stack file relative to `packages/lpst-infra`. */
  readonly stack: string;
  readonly target: 'cloudflare-workers';
  /** Canonical public entry URL checked after deploy. */
  readonly url: string;
  /** Deterministic Cloudflare Worker script name used for version snapshots & rollbacks. */
  readonly workerName: string;
}

export type Release = DockerRelease | CloudflareWorkerRelease;

const DOCKER = 'packages/lpst-infra/docker';
const WORKERS_SHARED_STACK = 'packages/lpst-infra/src/workers.stack.ts';

// `lpst-server` deploys first to Hetzner via Docker digest; the three web apps
// deploy to Cloudflare Workers via Alchemy (`@alchemy.run/cloudflare`).
// GitHub environment names are kept stable so repository secrets remain wired.
export const RELEASES: readonly Release[] = [
  {
    app: '',
    dockerfile: `${DOCKER}/server.Dockerfile`,
    environment: 'backend',
    healthUrl: 'https://api.lepetitsaintthomas.com/health',
    image: 'lepetitsaintthomas/backend',
    project: 'lpst-server',
    service: 'backend',
    stack: '',
    target: 'docker',
    url: 'https://api.lepetitsaintthomas.com/health',
    workerName: '',
  },
  {
    app: 'lpst-restaurant',
    dockerfile: '',
    environment: 'website-restaurant',
    healthUrl: 'https://lepetitsaintthomas.com/api/health',
    image: '',
    project: 'lpst-restaurant',
    service: '',
    stack: 'src/restaurant.stack.ts',
    target: 'cloudflare-workers',
    url: 'https://lepetitsaintthomas.com/',
    workerName: 'lpst-restaurant-prod',
  },
  {
    app: 'lpst-admin',
    dockerfile: '',
    environment: 'website-admin',
    healthUrl: 'https://admin.lepetitsaintthomas.com/api/health',
    image: '',
    project: 'lpst-admin',
    service: '',
    stack: 'src/admin.stack.ts',
    target: 'cloudflare-workers',
    url: 'https://admin.lepetitsaintthomas.com/',
    workerName: 'lpst-admin-prod',
  },
  {
    app: 'lpst-housing',
    dockerfile: '',
    environment: 'website-housing',
    healthUrl: 'https://leclosdupetitsaintthomas.com/api/health',
    image: '',
    project: 'lpst-housing',
    service: '',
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
  const serverDockerfileChanged = changedFiles.includes(
    `${DOCKER}/server.Dockerfile`
  );
  const sharedWorkersStackChanged = changedFiles.includes(WORKERS_SHARED_STACK);

  return RELEASES.filter((release) => {
    if (affectedProjects.includes(release.project)) {
      return true;
    }

    if (release.target === 'docker') {
      return serverDockerfileChanged;
    }

    return (
      sharedWorkersStackChanged ||
      changedFiles.includes(`packages/lpst-infra/${release.stack}`)
    );
  });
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
        run(['git', 'diff', '--name-only', base, head]).split('\n')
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
    await Bun.write(
      output,
      `${await Bun.file(output).text()}${lines.join('\n')}\n`
    );
  }
}
