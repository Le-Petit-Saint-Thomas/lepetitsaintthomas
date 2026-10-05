import { createRequire } from 'module';
import { readFileSync } from 'fs';
import { resolve } from 'path';

// Load the actual production dependency, without adding a second direct copy.
const awilixRequire = createRequire(require.resolve('awilix'));
const fastGlobRequire = createRequire(awilixRequire.resolve('fast-glob'));
const micromatchRequire = createRequire(fastGlobRequire.resolve('micromatch'));
const braces = micromatchRequire('braces') as {
  (pattern: string): string[];
  parse(pattern: string): unknown;
  compile(pattern: string): string;
  expand(pattern: string): string[];
  stringify(pattern: string): string;
};

const operations: [string, (pattern: string) => unknown][] = [
  ['default', (pattern) => braces(pattern)],
  ['parse', (pattern) => braces.parse(pattern)],
  ['compile', (pattern) => braces.compile(pattern)],
  ['expand', (pattern) => braces.expand(pattern)],
  ['stringify', (pattern) => braces.stringify(pattern)],
];

describe('patched production braces parser (GHSA-vfj7-8cjw-p6xm)', () => {
  it('limits the audit exception to the one tested dependency version', () => {
    const lockfile = readFileSync(resolve(__dirname, '../../../../pnpm-lock.yaml'), 'utf8');
    const versions = [...lockfile.matchAll(/^  braces@([^:\n]+):$/gm)].map(
      (match) => match[1].split('(')[0],
    );
    expect(new Set(versions)).toEqual(new Set(['3.0.3']));
    expect(micromatchRequire('braces/package.json').version).toBe('3.0.3');
  });

  it.each(operations)('%s rejects deep braces before a recursive walk', (_name, run) => {
    const pattern = '{'.repeat(4000) + 'x' + '}'.repeat(4000);
    expect(() => run(pattern)).toThrow(SyntaxError);
    expect(() => run(pattern)).toThrow(/nesting.*100/);
  });

  it.each(operations)('%s bounds parentheses as well as braces', (_name, run) => {
    expect(() => run('('.repeat(101) + 'x' + ')'.repeat(101))).toThrow(SyntaxError);
  });

  it.each(operations)('%s bounds mixed and unclosed groups', (_name, run) => {
    expect(() => run('{('.repeat(51) + 'x' + ')}'.repeat(51))).toThrow(SyntaxError);
    expect(() => run('{'.repeat(101) + 'x')).toThrow(SyntaxError);
  });

  it('accepts 100 nested groups and rejects the next group', () => {
    const pattern = '{'.repeat(100) + 'x' + '}'.repeat(100);
    expect(braces.compile(pattern)).toBe(pattern);
    expect(braces.expand(pattern)).toEqual([pattern]);
    expect(() => braces.parse('{' + pattern + '}')).toThrow(SyntaxError);
  });

  it('preserves ordinary module glob alternatives and ranges', () => {
    expect(braces.compile('src/*.{ts,js}')).toBe('src/*.(ts|js)');
    expect(braces.expand('src/{application,infrastructure}/*.{ts,js}')).toEqual([
      'src/application/*.ts',
      'src/application/*.js',
      'src/infrastructure/*.ts',
      'src/infrastructure/*.js',
    ]);
    expect(braces.expand('menu-{1..3}.pdf')).toEqual(['menu-1.pdf', 'menu-2.pdf', 'menu-3.pdf']);
  });

  it('does not count sibling groups as nesting', () => {
    expect(braces.compile('{a,b}'.repeat(101))).toBe('(a|b)'.repeat(101));
  });

  it('keeps escaped and quoted braces literal', () => {
    expect(braces.compile('\\{'.repeat(101) + 'x')).toBe('{'.repeat(101) + 'x');
    expect(braces.compile('"' + '{'.repeat(101) + 'x' + '"')).toBe('{'.repeat(101) + 'x');
  });
});
