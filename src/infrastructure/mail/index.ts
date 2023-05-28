import nodemailer from 'nodemailer';
import { IMail } from '@application/interfaces';

export const buildMailSender = (): IMail => {
  const transport = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT),
    secure: false,
    requireTLS: true,
    auth: {
      user: process.env.MAIL_USER,
      pass: process.env.MAIL_PASS,
    },
    logger: true,
  });

  return {
    async send({ to, subject, html }) {
      const { response } = await transport.sendMail({
        from: process.env.MAIL_USER,
        to,
        subject,
        html,
      });

      return {
        response,
      };
    },
  };
};
