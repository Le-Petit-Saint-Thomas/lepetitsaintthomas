import type { Dependencies } from '@infrastructure/di';

import { buildCreateNewsletterSubscriptionHandler } from './commandHandlers/create-newsletter-subscription';
import { buildGetNewsletterSubscriptionHandler } from './queryHandlers/get-newsletter-subscription';
import { buildListNewsletterSubscriptionHandler } from './queryHandlers/list-newsletter-subscription';

export const buildNewsletterSubscription = (dependencies: Dependencies) => ({
  commands: {
    createNewsletterSubscription: buildCreateNewsletterSubscriptionHandler(dependencies),
  },
  queries: {
    getNewsletterSubscription: buildGetNewsletterSubscriptionHandler(dependencies),
    listNewsletterSubscription: buildListNewsletterSubscriptionHandler(dependencies),
  },
});
