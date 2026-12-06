// What the TypeScript changes in the scenario and Make does not have yet
// (make/unpushed.ts): the round-trip test allows these differences from
// live.fixture.json and no other. Empty this list once `make:push --apply`
// has written them and refreshed the fixture.
import type { UnpushedChange } from '../../unpushed.ts';

export const unpushed: readonly UnpushedChange[] = [];
