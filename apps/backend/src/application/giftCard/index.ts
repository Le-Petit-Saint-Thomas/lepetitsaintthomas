import { Dependencies } from '@infrastructure/di';
import { buildCreateGiftCardHandler } from './commandHandlers';

export const buildGiftCard = (dependencies: Dependencies) => {
  return {
    commands: {
      createGiftCard: buildCreateGiftCardHandler(dependencies),
    },
  };
};
