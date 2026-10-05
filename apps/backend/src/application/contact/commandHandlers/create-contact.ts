import fs from 'node:fs';
import path from 'node:path';

import { ValidationError } from '@application/exceptions/validation';
import type { Dependencies } from '@infrastructure/di';
import { compile } from 'handlebars';
import { z } from 'zod';

import { requireReservationEmail } from '../../mail-config';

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
      email: z.string().trim().email(),
      firstName: z.string().trim().min(1).max(100),
      lastName: z.string().trim().min(1).max(100),
      message: z.string().trim().min(1).max(5000),
      phone: z.string().trim().max(40).optional().or(z.literal('')),
    });

    await schema.parseAsync(command);
  } catch (error) {
    if (error instanceof z.ZodError) {
      throw new ValidationError(error.issues);
    }
    throw error;
  }
};

export const buildCreateContactHandler = ({
  mail,
  logger,
}: Pick<Dependencies, 'logger' | 'mail'>) =>
  async function createContactCommand(command: CreateContactCommand) {
    await validate(command);

    const firstName = command.firstName.trim();
    const lastName = command.lastName.trim();
    const email = command.email.trim();
    const phone = command.phone?.trim() || '';
    const message = command.message.trim();

    const lcstTemplate = fs.readFileSync(path.join(__dirname, '/contact.html.hbs'), 'utf-8');
    const clientTemplate = fs.readFileSync(
      path.join(__dirname, '/clientContact.html.hbs'),
      'utf-8'
    );

    const templateValues = { email, firstName, lastName, message, phone };

    // Send to the gîte's contact inbox, with the visitor as reply-to so the
    // owner can answer them directly from their mail client.
    const recipient = process.env.LCST_CONTACT_EMAIL ?? requireReservationEmail();

    const [{ response: client }, { response: leclosdupetitsaintthomas }] = await Promise.all([
      mail.send({
        html: compile(clientTemplate)(templateValues),
        subject: 'Le Clos du Petit Saint Thomas - Nous avons bien reçu votre message',
        to: email,
      }),
      mail.send({
        html: compile(lcstTemplate)(templateValues),
        replyTo: email,
        subject: `Le Clos du Petit Saint Thomas - Nouveau message de ${firstName} ${lastName}`,
        to: recipient,
      }),
    ]);

    logger.info({
      message: {
        contact: { client, from: email, leclosdupetitsaintthomas },
      },
    });

    return { success: true };
  };
