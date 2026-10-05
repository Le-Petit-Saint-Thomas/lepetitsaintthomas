import type { INewsletterSubscriptionRepository } from '@application/interfaces/i-newsletter-repository';
import { NewsletterSubscription } from '@domain/entities/newsletter-subscription';
import type { Dependencies } from '@infrastructure/di';
import type { NewsletterSubscription as NewsletterSubscriptionModel } from '@prisma/client';

const toEntity = (newsletterSubscription: NewsletterSubscriptionModel) =>
  new NewsletterSubscription({
    ...newsletterSubscription,
  });

export const buildNewsletterSubscriptionRepository = ({
  db,
}: Pick<Dependencies, 'db'>): INewsletterSubscriptionRepository => ({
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
});
