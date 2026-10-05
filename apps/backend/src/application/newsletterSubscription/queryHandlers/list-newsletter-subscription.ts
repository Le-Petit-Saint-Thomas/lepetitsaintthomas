import { ValidationError } from '@application/exceptions/validation';
import type { NewsletterSubscription } from '@domain/entities/newsletter-subscription';
import type { Dependencies } from '@infrastructure/di';
import { z } from 'zod';

export const ListNewsletterSubscriptionDTO = ({
  count,
  pageNumber,
  pageSize,
  newsletterSubscriptions,
}: {
  count: number;
  pageNumber: number;
  pageSize: number;
  newsletterSubscriptions: NewsletterSubscription[];
}) => {
  const totalPages = Math.ceil(count / pageSize);

  return {
    count,
    hasNextPage: pageNumber < totalPages,
    hasPreviousPage: pageNumber > 1,
    newsletterSubscriptions: newsletterSubscriptions.map((newsletterSubscription) => {
      const { id, email, createdAt, updatedAt } = newsletterSubscription;

      return {
        createdAt,
        email,
        id,
        updatedAt,
      };
    }),
    pageNumber,
    pageSize,
    totalPages,
  };
};

export type ListNewsletterSubscriptionsQuery = Readonly<{
  pageNumber: number;
  pageSize: number;
}>;

export const validate = async (query: ListNewsletterSubscriptionsQuery) => {
  try {
    const schema = z.object({
      pageNumber: z.number().min(1).int().positive(),
      pageSize: z.number().min(1).max(50).int().positive(),
    });

    await schema.parseAsync(query);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildListNewsletterSubscriptionHandler = ({
  newsletterSubscriptionRepository,
}: Pick<Dependencies, 'newsletterSubscriptionRepository'>) =>
  async function listNewsletterSubscriptionQuery(query: ListNewsletterSubscriptionsQuery) {
    await validate(query);

    const { pageNumber, pageSize } = query;

    const { count, newsletterSubscriptions } = await newsletterSubscriptionRepository.list({
      pageNumber,
      pageSize,
    });

    return ListNewsletterSubscriptionDTO({
      count,
      newsletterSubscriptions,
      pageNumber,
      pageSize,
    });
  };
