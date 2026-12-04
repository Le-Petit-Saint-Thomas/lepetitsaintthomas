/// <reference types="bun" />

declare module 'vitest' {
  import type * as BunTest from 'bun:test';

  export {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    it,
    jest,
    mock,
    setSystemTime,
    spyOn,
    test,
  } from 'bun:test';

  export const vi: typeof BunTest.vi & {
    stubEnv: (name: string, value: string | undefined) => void;
    unstubAllEnvs: () => void;
  };
}
