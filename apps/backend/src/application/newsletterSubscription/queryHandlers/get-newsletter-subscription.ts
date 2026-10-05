import { NotFoundError } from '@application/exceptions/not-found';
import type { NewsletterSubscription } from '@domain/entities/newsletter-subscription';
import type { Dependencies } from '@infrastructure/di';

export const GetNewsletterSubscriptionDTO = (newsletterSubscription: NewsletterSubscription) => {
  const { id, email, createdAt, updatedAt } = newsletterSubscription;
  return {
    createdAt,
    email,
    id,
    updatedAt,
  };
};

export type GetNewsletterSubscriptionQuery = Readonly<{
  id: string;
}>;

export const buildGetNewsletterSubscriptionHandler = ({
  newsletterSubscriptionRepository,
}: Pick<Dependencies, 'newsletterSubscriptionRepository'>) =>
  async function getNewsletterSubscriptionQuery({ id }: GetNewsletterSubscriptionQuery) {
    const newsletterSubscription = await newsletterSubscriptionRepository.getById({ id });
    if (!newsletterSubscription) {
      throw new NotFoundError(`Newsletter subscription ${id} does does not exist`);
    }
    return GetNewsletterSubscriptionDTO(newsletterSubscription);
  };
