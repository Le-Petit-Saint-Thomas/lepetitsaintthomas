import { z } from 'zod';

import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';
import { NewsletterSubscription } from '@domain/entities';

import fs from 'fs';
import { compile } from 'handlebars';
import path from 'path';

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
    const zodError = error as z.ZodError;
    throw new ValidationException(zodError.issues);
  }
};

export const buildCreateNewsletterSubscriptionHandler = ({
  newsletterSubscriptionRepository,
  mail,
  logger,
}: Pick<Dependencies, 'logger' | 'mail' | 'newsletterSubscriptionRepository'>) => {
  return async function createNewsletterSubscriptionCommand(
    command: CreateNewsletterSubscriptionCommand,
  ) {
    const { email } = command;

    await validate(command);

    const newsletterSubscription = new NewsletterSubscription({
      email,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const lpstTemplate = fs.readFileSync(
      path.join(__dirname, '/newsletterSubscription.html.hbs'),
      'utf8',
    );

    const [{ response: lepetitsaintthomas }] = await Promise.all([
      await mail.send({
        to: process.env.LPST_RESERVATION_EMAIL!,
        subject: `Le Petit Saint Thomas - Nouvelle inscription à notre newsletter !`,
        html: compile(lpstTemplate)({ email }),
      }),
    ]);

    logger.info({
      message: {
        lepetitsaintthomas,
      },
    });

    const { id } = await newsletterSubscriptionRepository.create({ newsletterSubscription });

    return { id };
  };
};
