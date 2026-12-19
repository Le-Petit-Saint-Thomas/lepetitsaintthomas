// What the TypeScript changes in the scenario and Make does not have yet
// (make/unpushed.ts): the round-trip test allows these differences from
// live.fixture.json and no other. Empty this list once `make:push --apply`
// has written them and refreshed the fixture.
import type { UnpushedChange } from '../../unpushed.ts';

export const unpushed: readonly UnpushedChange[] = [
  {
    kind: 'order',
    live: [6, 12, 16, 11, 9, 14, 7, 10, 8, 17, 18, 19],
  },
  {
    kind: 'field',
    live: {
      firstName: '{{6.payer.firstName}}',
      lastName: '{{6.payer.lastName}}',
      paymentDate:
        '{{replace(replace(6.raw; "~.*payment_date.{4}"; emptystring); "~.{3}payment_status.*"; emptystring)}}',
    },
    module: 16,
    path: ['mapper', 'dataStructureBodyContent'],
  },
];
