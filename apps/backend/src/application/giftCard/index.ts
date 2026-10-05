import type { Dependencies } from '@infrastructure/di';

import { buildCreateGiftCardHandler } from './commandHandlers/create-gift-card';

export const buildGiftCard = (dependencies: Dependencies) => ({
  commands: {
    createGiftCard: buildCreateGiftCardHandler(dependencies),
  },
});
