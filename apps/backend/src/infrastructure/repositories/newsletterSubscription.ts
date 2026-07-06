import { NewsletterSubscription as NewsletterSubscriptionModel } from '@prisma/client';
import { INewsletterSubscriptionRepository } from '@application/interfaces';
import { Dependencies } from '@infrastructure/di';
import { NewsletterSubscription } from '@domain/entities';

export const buildNewsletterSubscriptionRepository = ({
  db,
}: Pick<Dependencies, 'db'>): INewsletterSubscriptionRepository => {
  const toEntity = (newsletterSubscription: NewsletterSubscriptionModel) => {
    return new NewsletterSubscription({
      ...newsletterSubscription,
    });
  };

  return {
    async create({ newsletterSubscription }) {
      const { email } = newsletterSubscription;

      const { id } = await db.newsletterSubscription.create({
        data: {
          email,
        },
      });

      return {
        id,
      };
    },
    async getById({ id }) {
      const booking = await db.newsletterSubscription.findFirst({ where: { id } });

      if (!booking) {
        return null;
      }

      return toEntity(booking);
    },
    async list({ pageNumber, pageSize }) {
      const count = await db.newsletterSubscription.count();

      const newsletterSubscriptions = await db.newsletterSubscription.findMany({
        skip: (pageNumber - 1) * pageSize,
        take: pageSize,
      });

      return {
        count,
        newsletterSubscriptions: newsletterSubscriptions.map(toEntity),
      };
    },
  };
};
