import { existsSync } from 'node:fs';

// Filtered Docker installs run before the source is copied and without Git.
if (
  process.env.CI === 'true' ||
  process.env.CI === '1' ||
  process.env.HUSKY === '0' ||
  process.env.NODE_ENV === 'production' ||
  !existsSync('.git')
) {
  process.exit(0);
}

const { default: husky } = await import('husky');
const error = husky();
if (error) {
  throw new Error(error);
}
