import { Config, Context, Duration, Effect, Layer, Redacted, Schema } from 'effect';
import type { RenderedEmail } from 'lpst-emails';
import { createTransport } from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

/**
 * Total upper bound for one SMTP delivery (nested inside the Worker's 15s POST
 * timeout alongside Turnstile's 5s cap). Nodemailer's defaults are 120s
 * connect / 600s socket, which otherwise wedge requests when SMTP stalls.
 */
export const DEFAULT_MAIL_TIMEOUT = Duration.seconds(10);

const SMTP_CONNECT_TIMEOUT_MS = 4000;
const SMTP_GREETING_TIMEOUT_MS = 4000;
const SMTP_SOCKET_TIMEOUT_MS = 8000;
const SMTP_DNS_TIMEOUT_MS = 4000;

export class MailFailed extends Schema.TaggedError<MailFailed, { readonly brand: unique symbol }>()(
  'MailFailed',
  {
    cause: Schema.Unknown,
  }
) {}

/** Bounds any SMTP send effect with an explicit timeout failure. */
export const withMailTimeout = <A>(
  effect: Effect.Effect<A, MailFailed>,
  timeout: Duration.Input = DEFAULT_MAIL_TIMEOUT
): Effect.Effect<A, MailFailed> =>
  effect.pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(new MailFailed({ cause: 'SMTP send timed out' })),
    })
  );

export interface Outgoing {
  readonly email: RenderedEmail;
  readonly replyTo?: string | undefined;
  readonly to: string;
}

export interface MailerService {
  /** Sends one email; the answer is the SMTP server's reply line. */
  readonly send: (mail: Outgoing) => Effect.Effect<string, MailFailed>;
}

/** The SMTP transport every email leaves through. */
export class Mailer extends Context.Service<Mailer, MailerService>()('lpst-server/mail/Mailer') {}

/** Where the restaurant reads reservations and newsletter subscriptions. */
export const reservationInbox = Config.String('LPST_RESERVATION_EMAIL');

/** Where Le Clos reads its contact form; the restaurant's inbox otherwise. */
export const housingInbox = Config.String('LCST_CONTACT_EMAIL').pipe(
  Config.orElse(() => reservationInbox)
);

const flag = (name: string) =>
  Config.String(name).pipe(
    Config.map((value) => value !== 'false'),
    Config.option
  );

// MAIL_SECURE defaults to true (implicit TLS, port 465). MAIL_REQUIRE_TLS
// follows it unless set. Gmail on 587: MAIL_SECURE=false, MAIL_REQUIRE_TLS=true.
export const MailerLive = Layer.effect(
  Mailer,
  Effect.gen(function* MailerLive() {
    const host = yield* Config.String('MAIL_HOST');
    const port = yield* Config.Port('MAIL_PORT');
    const user = yield* Config.option(Config.String('MAIL_USER'));
    const pass = yield* Config.option(Config.Redacted('MAIL_PASS'));
    const from = yield* Config.option(Config.String('MAIL_FROM'));
    const secureSetting = yield* flag('MAIL_SECURE');
    const requireTlsSetting = yield* flag('MAIL_REQUIRE_TLS');
    const secure = secureSetting._tag === 'Some' ? secureSetting.value : true;

    const transportOptions: SMTPTransport.Options = {
      connectionTimeout: SMTP_CONNECT_TIMEOUT_MS,
      dnsTimeout: SMTP_DNS_TIMEOUT_MS,
      greetingTimeout: SMTP_GREETING_TIMEOUT_MS,
      host,
      port,
      requireTLS: requireTlsSetting._tag === 'Some' ? requireTlsSetting.value : secure,
      secure,
      socketTimeout: SMTP_SOCKET_TIMEOUT_MS,
    };

    if (user._tag === 'Some' && user.value !== '') {
      transportOptions.auth = {
        pass: pass._tag === 'Some' ? Redacted.value(pass.value) : '',
        user: user.value,
      };
    }

    const transport = yield* Effect.acquireRelease(
      Effect.sync(() => createTransport(transportOptions)),
      (opened) =>
        Effect.sync(() => {
          opened.close();
        })
    );

    // MAIL_FROM, or the account the mail is sent as.
    const account = user._tag === 'Some' ? user.value : undefined;
    const sender = from._tag === 'Some' ? from.value : account;

    return {
      send: ({ email, replyTo, to }) =>
        withMailTimeout(
          Effect.tryPromise({
            catch: (cause) => new MailFailed({ cause }),
            try: () =>
              transport.sendMail({
                from: sender,
                html: email.html,
                replyTo,
                subject: email.subject,
                text: email.text,
                to,
              }),
          }).pipe(Effect.map((sent) => sent.response))
        ),
    };
  })
);
