import type { Dependencies } from '@infrastructure/di';

import { buildCreateContactHandler } from './commandHandlers/create-contact';

export const buildContact = (dependencies: Dependencies) => ({
  commands: {
    createContact: buildCreateContactHandler(dependencies),
  },
});
