import fs from 'node:fs';
import path from 'node:path';

import { ValidationError } from '@application/exceptions/validation';
import { NewsletterSubscription } from '@domain/entities/newsletter-subscription';
import type { Dependencies } from '@infrastructure/di';
import { compile } from 'handlebars';
import { z } from 'zod';

import { requireReservationEmail } from '../../mail-config';

export type CreateNewsletterSubscriptionCommand = Readonly<{
  email: string;
}>;

const validate = async (command: CreateNewsletterSubscriptionCommand) => {
  try {
    const schema = z.object({
      email: z.string().email(),
    });

    await schema.parseAsync(command);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildCreateNewsletterSubscriptionHandler = ({
  newsletterSubscriptionRepository,
  mail,
  logger,
}: Pick<Dependencies, 'logger' | 'mail' | 'newsletterSubscriptionRepository'>) =>
  async function createNewsletterSubscriptionCommand(command: CreateNewsletterSubscriptionCommand) {
    const { email } = command;

    await validate(command);

    const newsletterSubscription = new NewsletterSubscription({
      createdAt: new Date(),
      email,
      updatedAt: new Date(),
    });

    const lpstTemplate = fs.readFileSync(
      path.join(__dirname, '/newsletterSubscription.html.hbs'),
      'utf-8'
    );

    const { response: lepetitsaintthomas } = await mail.send({
      html: compile(lpstTemplate)({ email }),
      subject: 'Le Petit Saint Thomas - Nouvelle inscription à notre newsletter !',
      to: requireReservationEmail(),
    });

    logger.info({
      message: {
        lepetitsaintthomas,
      },
    });

    const { id } = await newsletterSubscriptionRepository.create({ newsletterSubscription });

    return { id };
  };
