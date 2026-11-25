import { Cause, Effect, Exit } from 'effect';
import { describe, expect, it } from 'vitest';

import { describeFailure, parseFlags, UsageError } from './cli.ts';
import { MakeRequestFailed } from './client.ts';
import { LiveEditedSinceFixture } from './commands.ts';

describe('parseFlags', () => {
  it('answers the known flags given', async () => {
    const flags = await Effect.runPromise(
      parseFlags(['--apply'], ['--apply', '--force'])
    );

    expect([...flags]).toStrictEqual(['--apply']);
  });

  it('refuses anything else', async () => {
    const exit = await Effect.runPromiseExit(
      parseFlags(['--aply'], ['--apply', '--force'])
    );

    expect(exit).toStrictEqual(
      Exit.fail(
        new UsageError({ message: 'Unknown --aply; expected --apply, --force' })
      )
    );
  });
});

describe('describeFailure', () => {
  it('says what Make answered', () => {
    const text = describeFailure(
      Cause.fail(
        new MakeRequestFailed({
          message: 'Access denied.',
          operation: 'update',
          scenarioId: 3_762_815,
          status: 403,
        })
      )
    );

    expect(text).toBe(
      'Make answered 403 to the update of scenario 3762815: Access denied.'
    );
  });

  it('lists the edits made in Make when a push is refused', () => {
    const text = describeFailure(
      Cause.fail(
        new LiveEditedSinceFixture({
          changes: [
            {
              after: 2,
              before: 1,
              kind: 'changed',
              path: 'blueprint.flow[#6].version',
            },
          ],
          scenarioId: 3_762_815,
        })
      )
    );

    expect(text).toContain('~ blueprint.flow[#6].version: 1 → 2');
    expect(text).toContain('--force');
  });
});
