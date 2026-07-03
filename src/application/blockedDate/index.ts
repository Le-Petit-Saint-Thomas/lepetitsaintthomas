import { Dependencies } from '@infrastructure/di';
import { buildBlockDatesHandler, buildUnblockDateHandler } from './commandHandlers';
import { buildListBlockedDatesHandler } from './queryHandlers';

export const buildBlockedDate = (dependencies: Dependencies) => {
  return {
    commands: {
      blockDates: buildBlockDatesHandler(dependencies),
      unblockDate: buildUnblockDateHandler(dependencies),
    },
    queries: {
      listBlockedDates: buildListBlockedDatesHandler(dependencies),
    },
  };
};
