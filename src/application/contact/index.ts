import { Dependencies } from '@infrastructure/di';

import { buildCreateContactHandler } from './commandHandlers';

export const buildContact = (dependencies: Dependencies) => {
  return {
    commands: {
      createContact: buildCreateContactHandler(dependencies),
    },
  };
};
