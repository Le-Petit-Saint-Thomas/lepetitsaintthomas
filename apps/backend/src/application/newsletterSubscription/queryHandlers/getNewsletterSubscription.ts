import { Dependencies } from '@infrastructure/di';
import { NotFoundException } from '@application/exceptions';
import { NewsletterSubscription } from '@domain/entities';

export function GetNewsletterSubscriptionDTO(newsletterSubscription: NewsletterSubscription) {
  const { id, email, createdAt, updatedAt } = newsletterSubscription;

  return {
    id,
    email,
    createdAt,
    updatedAt,
  };
}

export type GetNewsletterSubscriptionQuery = Readonly<{
  id: string;
}>;

export function buildGetNewsletterSubscriptionHandler({
  newsletterSubscriptionRepository,
}: Pick<Dependencies, 'newsletterSubscriptionRepository'>) {
  return async function getNewsletterSubscriptionQuery({ id }: GetNewsletterSubscriptionQuery) {
    const newsletterSubscription = await newsletterSubscriptionRepository.getById({ id });

    if (!newsletterSubscription) {
      throw new NotFoundException(`Newsletter subscription ${id} does does not exist`);
    }

    return GetNewsletterSubscriptionDTO(newsletterSubscription);
  };
}
