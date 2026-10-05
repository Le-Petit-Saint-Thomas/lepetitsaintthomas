import type { NewsletterSubscription } from '@domain/entities/newsletter-subscription';

export interface INewsletterSubscriptionRepository {
  create: (parameters: { newsletterSubscription: NewsletterSubscription }) => Promise<{
    id: string;
  }>;
  getById: (parameters: { id: string }) => Promise<NewsletterSubscription | null>;
  list: (parameters: { pageNumber: number; pageSize: number }) => Promise<{
    count: number;
    newsletterSubscriptions: NewsletterSubscription[];
  }>;
}
