export class NewsletterSubscription {
  public id?: string;

  public email: string;

  public createdAt: Date;

  public updatedAt: Date;

  constructor(newsletterSubscription: {
    id?: string;
    email: string;
    createdAt: Date;
    updatedAt: Date;
  }) {
    this.id = newsletterSubscription.id;
    this.email = newsletterSubscription.email;
    this.createdAt = newsletterSubscription.createdAt;
    this.updatedAt = newsletterSubscription.updatedAt;
  }
}
