// What the TypeScript changes in the scenario and Make does not have yet
// (make/unpushed.ts): the round-trip test allows these differences from
// live.fixture.json and no other. Empty this list once `make:push --apply`
// has written them and refreshed the fixture.
import type { UnpushedChange } from '../../unpushed.ts';

export const unpushed: readonly UnpushedChange[] = [
  // Both emails take the restaurant's restored layout (the rust header and
  // footer of the emails sent before 24 November 2026).
  {
    kind: 'field',
    live: 'file:gift-card.html sha256:1d33733b6509b07fa35e5d2221b73ae7868bbe1ffc7b2ff0e99829f9857ab9b3',
    module: 8,
    path: ['mapper', 'content'],
  },
  {
    kind: 'field',
    live: 'file:gift-card-notice.html sha256:e507e93c4363eba807d22827c5f3b2142809e37fd7dcb6174b85b88fb1cad7a5',
    module: 19,
    path: ['mapper', 'content'],
  },
];
