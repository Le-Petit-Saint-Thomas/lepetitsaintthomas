// Which applications a merge to main releases: the deployable projects Nx
// says the commit affects (its own files, the packages it imports, the
// lockfile), or all of them when the images' Dockerfiles changed. CI's
// `plan` job runs it and builds its release matrix from the answer.
//
//   bun scripts/release-plan.ts <base> <head>
//
// A base that is all zeroes (a branch's first push) or missing releases
// everything: there is nothing to compare with.

export interface Release {
  /** The build's `APP` argument; empty for the server's own Dockerfile. */
  readonly app: string;
  readonly dockerfile: string;
  /** The GitHub environment holding the deployment's secrets. */
  readonly environment: string;
  /** The image's Docker Hub repository. */
  readonly image: string;
  /** The Nx project. */
  readonly project: string;
  /** The service's name in the host's compose file. */
  readonly service: string;
  /** Answers 2xx or 3xx once the release is live. */
  readonly url: string;
}

const DOCKER = 'packages/lpst-infra/docker';

// The compose service, image and environment names are the ones the host
// and GitHub already know: renaming one is a change on both sides.
export const RELEASES: readonly Release[] = [
  {
    app: '',
    dockerfile: `${DOCKER}/server.Dockerfile`,
    environment: 'backend',
    image: 'lepetitsaintthomas/backend',
    project: 'lpst-server',
    service: 'backend',
    url: 'https://api.lepetitsaintthomas.com/health',
  },
  {
    app: 'lpst-restaurant',
    dockerfile: `${DOCKER}/web.Dockerfile`,
    environment: 'website-restaurant',
    image: 'lepetitsaintthomas/web-restaurant',
    project: 'lpst-restaurant',
    service: 'restaurant',
    url: 'https://lepetitsaintthomas.com/',
  },
  {
    app: 'lpst-admin',
    dockerfile: `${DOCKER}/web.Dockerfile`,
    environment: 'website-admin',
    image: 'lepetitsaintthomas/web-admin',
    project: 'lpst-admin',
    service: 'admin',
    url: 'https://admin.lepetitsaintthomas.com/',
  },
  {
    app: 'lpst-housing',
    dockerfile: `${DOCKER}/web.Dockerfile`,
    environment: 'website-housing',
    image: 'lepetitsaintthomas/web-housing',
    project: 'lpst-housing',
    service: 'housing',
    url: 'https://leclosdupetitsaintthomas.com/',
  },
];

/** The releases a change calls for, in the order they are deployed. */
export const planReleases = (
  affectedProjects: readonly string[],
  changedFiles: readonly string[]
): readonly Release[] => {
  const server = changedFiles.includes(`${DOCKER}/server.Dockerfile`);
  const web = changedFiles.includes(`${DOCKER}/web.Dockerfile`);

  return RELEASES.filter(
    (release) =>
      affectedProjects.includes(release.project) ||
      (release.app === '' ? server : web)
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

if (import.meta.main) {
  const [base = '', head = 'HEAD'] = process.argv.slice(2);
  const comparable = /^[0-9a-f]{40}$/u.test(base) && !/^0+$/u.test(base);

  const releases = comparable
    ? planReleases(
        // SAFETY: `nx show projects --json` prints an array of project names.
        JSON.parse(
          run([
            'node_modules/.bin/nx',
            'show',
            'projects',
            '--affected',
            `--base=${base}`,
            `--head=${head}`,
            '--json',
          ])
        ) as string[],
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
