// What the TypeScript changes in the scenario and Make does not have yet
// (make/unpushed.ts): the round-trip test allows these differences from
// live.fixture.json and no other. Empty this list once `make:push --apply`
// has written them and refreshed the fixture.
import type { UnpushedChange } from '../../unpushed.ts';

export const unpushed: readonly UnpushedChange[] = [
  // The buyer's email: lpst-emails' template (the restaurant's layout, with
  // its rust header and footer), in place of the builder's export Make
  // holds.
  {
    kind: 'field',
    live: 'file:email.html sha256:b33d666c052ac1e1ef154a75ec0ccd1eefc3af38e72ee1c97c89a7d2ee85748f',
    module: 8,
    path: ['mapper', 'content'],
  },
  // The restaurant's notice: the amount and the date written out, then the
  // email, after the buyer's.
  { kind: 'module', module: 17 },
  { kind: 'module', module: 18 },
  { kind: 'module', module: 19 },
];
