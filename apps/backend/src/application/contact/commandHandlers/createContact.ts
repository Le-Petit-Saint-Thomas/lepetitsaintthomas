import { z } from 'zod';

import { ValidationException } from '@application/exceptions';
import { Dependencies } from '@infrastructure/di';

import fs from 'fs';
import { compile } from 'handlebars';
import path from 'path';

export type CreateContactCommand = Readonly<{
  firstName: string;
  lastName: string;
  email: string;
  phone?: string;
  message: string;
}>;

const validate = async (command: CreateContactCommand) => {
  try {
    const schema = z.object({
      firstName: z.string().trim().min(1).max(100),
      lastName: z.string().trim().min(1).max(100),
      email: z.string().trim().email(),
      phone: z.string().trim().max(40).optional().or(z.literal('')),
      message: z.string().trim().min(1).max(5000),
    });

    await schema.parseAsync(command);
  } catch (error) {
    const zodError = error as z.ZodError;
    throw new ValidationException(zodError.issues);
  }
};

export const buildCreateContactHandler = ({
  mail,
  logger,
}: Pick<Dependencies, 'logger' | 'mail'>) => {
  return async function createContactCommand(command: CreateContactCommand) {
    await validate(command);

    const firstName = command.firstName.trim();
    const lastName = command.lastName.trim();
    const email = command.email.trim();
    const phone = command.phone?.trim() || '';
    const message = command.message.trim();

    const lcstTemplate = fs.readFileSync(path.join(__dirname, '/contact.html.hbs'), 'utf8');
    const clientTemplate = fs.readFileSync(path.join(__dirname, '/clientContact.html.hbs'), 'utf8');

    const templateValues = { firstName, lastName, email, phone, message };

    // Send to the gîte's contact inbox, with the visitor as reply-to so the
    // owner can answer them directly from their mail client.
    const recipient = process.env.LCST_CONTACT_EMAIL ?? process.env.LPST_RESERVATION_EMAIL!;

    const [{ response: client }, { response: leclosdupetitsaintthomas }] = await Promise.all([
      mail.send({
        to: email,
        subject: 'Le Clos du Petit Saint Thomas - Nous avons bien reçu votre message',
        html: compile(clientTemplate)(templateValues),
      }),
      mail.send({
        to: recipient,
        replyTo: email,
        subject: `Le Clos du Petit Saint Thomas - Nouveau message de ${firstName} ${lastName}`,
        html: compile(lcstTemplate)(templateValues),
      }),
    ]);

    logger.info({
      message: {
        contact: { from: email, client, leclosdupetitsaintthomas },
      },
    });

    return { success: true };
  };
};
