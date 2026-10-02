import nodemailer from 'nodemailer';
import { IMail } from '@application/interfaces';

export const buildMailSender = (): IMail => {
  // Defaults preserve production behaviour (implicit TLS + auth).
  // For required STARTTLS on port 587, set MAIL_SECURE=false and MAIL_REQUIRE_TLS=true.
  const secure = process.env.MAIL_SECURE !== 'false';
  const requireTLS =
    process.env.MAIL_REQUIRE_TLS === undefined ? secure : process.env.MAIL_REQUIRE_TLS !== 'false';

  const transport = nodemailer.createTransport({
    host: process.env.MAIL_HOST,
    port: Number(process.env.MAIL_PORT),
    secure,
    requireTLS,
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
