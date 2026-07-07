/**
 * Tests live in tests/ (outside tsconfig's "include": ["src"]) so `tsc` never
 * compiles them into dist/; ts-jest typechecks them at test time instead.
 * The tsconfig overrides below swap module/moduleResolution from node16 to
 * commonjs/node for the CJS jest runtime — everything else (strict, paths
 * types) is inherited from ./tsconfig.json.
 */
/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      { tsconfig: { module: 'commonjs', moduleResolution: 'node' } },
    ],
  },
  moduleNameMapper: {
    '^@application/(.*)$': '<rootDir>/src/application/$1',
    '^@domain/(.*)$': '<rootDir>/src/domain/$1',
    '^@infrastructure/(.*)$': '<rootDir>/src/infrastructure/$1',
    '^@presentation/(.*)$': '<rootDir>/src/presentation/$1',
  },
};
