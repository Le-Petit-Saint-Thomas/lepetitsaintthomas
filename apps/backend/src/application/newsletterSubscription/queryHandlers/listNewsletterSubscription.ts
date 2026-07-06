import { ValidationException } from '@application/exceptions';
import { NewsletterSubscription } from '@domain/entities';
import { Dependencies } from '@infrastructure/di';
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
    hasPreviousPage: pageNumber > 1,
    hasNextPage: pageNumber < totalPages,
    pageNumber,
    pageSize,
    newsletterSubscriptions: newsletterSubscriptions.map((newsletterSubscription) => {
      const { id, email, createdAt, updatedAt } = newsletterSubscription;

      return {
        id,
        email,
        createdAt,
        updatedAt,
      };
    }),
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
    const zodError = error as z.ZodError;
    throw new ValidationException(zodError.issues);
  }
};

export const buildListNewsletterSubscriptionHandler = ({
  newsletterSubscriptionRepository,
}: Pick<Dependencies, 'newsletterSubscriptionRepository'>) => {
  return async function listNewsletterSubscriptionQuery(query: ListNewsletterSubscriptionsQuery) {
    await validate(query);

    const { pageNumber, pageSize } = query;

    const { count, newsletterSubscriptions } = await newsletterSubscriptionRepository.list({
      pageNumber,
      pageSize,
    });

    return ListNewsletterSubscriptionDTO({
      count,
      pageNumber,
      pageSize,
      newsletterSubscriptions,
    });
  };
};
