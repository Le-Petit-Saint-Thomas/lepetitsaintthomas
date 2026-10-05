import type { Dependencies } from '@infrastructure/di';

import { buildBlockDatesHandler } from './commandHandlers/block-dates';
import { buildUnblockDateHandler } from './commandHandlers/unblock-date';
import { buildListBlockedDatesHandler } from './queryHandlers/list-blocked-dates';

export const buildBlockedDate = (dependencies: Dependencies) => ({
  commands: {
    blockDates: buildBlockDatesHandler(dependencies),
    unblockDate: buildUnblockDateHandler(dependencies),
  },
  queries: {
    listBlockedDates: buildListBlockedDatesHandler(dependencies),
  },
});
