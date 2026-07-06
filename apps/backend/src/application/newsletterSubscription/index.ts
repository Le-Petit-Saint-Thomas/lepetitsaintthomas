import { Dependencies } from '@infrastructure/di';

import { buildCreateNewsletterSubscriptionHandler } from './commandHandlers';
import {
  buildGetNewsletterSubscriptionHandler,
  buildListNewsletterSubscriptionHandler,
} from './queryHandlers';

export const buildNewsletterSubscription = (dependencies: Dependencies) => {
  return {
    commands: {
      createNewsletterSubscription: buildCreateNewsletterSubscriptionHandler(dependencies),
    },
    queries: {
      getNewsletterSubscription: buildGetNewsletterSubscriptionHandler(dependencies),
      listNewsletterSubscription: buildListNewsletterSubscriptionHandler(dependencies),
    },
  };
};
