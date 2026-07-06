import nodemailer from 'nodemailer';
import { IMail } from '@application/interfaces';

export const buildMailSender = (): IMail => {
  // Defaults preserve production behaviour (implicit TLS + auth). Set
  // MAIL_SECURE=false for a local plaintext catcher such as Mailpit.
  const secure = process.env.MAIL_SECURE !== 'false';

  const transport = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT),
    secure,
    requireTLS: secure,
    auth: process.env.MAIL_USER
      ? { user: process.env.MAIL_USER, pass: process.env.MAIL_PASS }
      : undefined,
    logger: true,
  });

  return {
    async send({ to, subject, html, replyTo }) {
      const { response } = await transport.sendMail({
        from: process.env.MAIL_FROM ?? process.env.MAIL_USER,
        to,
        replyTo,
        subject,
        html,
      });

      return {
        response,
      };
    },
  };
};
