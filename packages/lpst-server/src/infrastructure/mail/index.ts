import type { IMail } from '@application/interfaces/i-mail';
import { createTransport } from 'nodemailer';

export const buildMailSender = (): IMail => {
  // Defaults preserve production behaviour (implicit TLS + auth).
  // For required STARTTLS on port 587, set MAIL_SECURE=false and MAIL_REQUIRE_TLS=true.
  const secure = process.env.MAIL_SECURE !== 'false';
  const requireTLS =
    process.env.MAIL_REQUIRE_TLS === undefined ? secure : process.env.MAIL_REQUIRE_TLS !== 'false';

  const transport = createTransport({
    auth: process.env.MAIL_USER
      ? { pass: process.env.MAIL_PASS, user: process.env.MAIL_USER }
      : undefined,
    host: process.env.MAIL_HOST,
    logger: true,
    port: Number(process.env.MAIL_PORT),
    requireTLS,
    secure,
  });

  return {
    async send({ to, subject, html, replyTo }) {
      const { response } = await transport.sendMail({
        from: process.env.MAIL_FROM ?? process.env.MAIL_USER,
        html,
        replyTo,
        subject,
        to,
      });

      return {
        response,
      };
    },
  };
};
