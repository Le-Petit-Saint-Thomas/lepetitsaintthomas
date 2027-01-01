// Outgoing email over the Gmail REST API (`gmail.googleapis.com`) using
// `@distilled.cloud/gcp` and a Google Workspace Service Account with
// Domain-Wide Delegation (RS256 JWT signed via WebCrypto, auto-refreshed).
import { fromServiceAccountKey } from '@distilled.cloud/gcp/Credentials';
import type { ServiceAccountKeyConfig } from '@distilled.cloud/gcp/Credentials';
import { sendUsersMessages } from '@distilled.cloud/gcp/gmail_v1';
import { Config, Context, Duration, Effect, Layer, Option, Redacted, Schema } from 'effect';
import { SecureRandom } from 'effect/crypto';
import { FetchHttpClient, HttpClient } from 'effect/http';
import type { RenderedEmail } from 'lpst-emails';

/**
 * Total upper bound for one Gmail API delivery (nested inside the Worker's
 * 15s POST timeout alongside Turnstile's 5s cap).
 */
export const DEFAULT_MAIL_TIMEOUT = Duration.seconds(10);

/** Narrowest OAuth scope required to send email as the delegated Workspace user. */
export const GMAIL_SEND_SCOPE = 'https://www.googleapis.com/auth/gmail.send';

const textEncoder = new TextEncoder();
const NON_ASCII_RE = /[^\u0020-\u007E]/u;
const SAFE_BOUNDARY_RE = /^[A-Za-z0-9'()+_,\-./:=?]{1,70}$/u;
const BASE64_LINE_LENGTH = 76;
// RFC 2047 §2 caps each encoded-word at 75 chars:
// `=?UTF-8?B?` (10) + 60 base64 chars (45 UTF-8 bytes) + `?=` (2) = 72 <= 75.
const MAX_RFC2047_CHUNK_BYTES = 45;

const hasForbiddenHeaderChar = (value: string): boolean => {
  for (const character of value) {
    const code = character.codePointAt(0) ?? 0;

    if (code === 0 || code === 10 || code === 13) {
      return true;
    }
  }

  return false;
};

export class MailFailed extends Schema.TaggedError<MailFailed, { readonly brand: unique symbol }>()(
  'MailFailed',
  {
    cause: Schema.Unknown,
  }
) {}

/** Bounds any mail send effect with an explicit timeout failure. */
export const withMailTimeout = <A>(
  effect: Effect.Effect<A, MailFailed>,
  timeout: Duration.Input = DEFAULT_MAIL_TIMEOUT
): Effect.Effect<A, MailFailed> =>
  effect.pipe(
    Effect.timeoutOrElse({
      duration: timeout,
      orElse: () => Effect.fail(new MailFailed({ cause: 'Gmail API send timed out' })),
    })
  );

export interface Outgoing {
  readonly email: RenderedEmail;
  readonly replyTo?: string | undefined;
  readonly to: string;
}

export interface MailerService {
  /** Sends one email; returns the Gmail message id (or transport receipt). */
  readonly send: (mail: Outgoing) => Effect.Effect<string, MailFailed>;
}

/** The transport every outgoing email leaves through. */
export class Mailer extends Context.Service<Mailer, MailerService>()('lpst-server/mail/Mailer') {}

/** Where the restaurant reads reservations and newsletter subscriptions. */
export const reservationInbox = Config.String('LPST_RESERVATION_EMAIL');

/** Where Le Clos reads its contact form; the restaurant's inbox otherwise. */
export const housingInbox = Config.String('LCST_CONTACT_EMAIL').pipe(
  Config.orElse(() => reservationInbox)
);

const encodeBase64Bytes = (bytes: Uint8Array): string => {
  const chunks: string[] = [];
  const step = 32_768;

  for (let offset = 0; offset < bytes.byteLength; offset += step) {
    const slice = bytes.subarray(offset, offset + step);
    let binary = '';

    for (const byte of slice) {
      binary += String.fromCodePoint(byte);
    }

    chunks.push(binary);
  }

  return btoa(chunks.join(''));
};

const wrapBase64 = (encoded: string): string => {
  const lines: string[] = [];

  for (let offset = 0; offset < encoded.length; offset += BASE64_LINE_LENGTH) {
    lines.push(encoded.slice(offset, offset + BASE64_LINE_LENGTH));
  }

  return lines.join('\r\n');
};

/** Encodes UTF-8 text as unpadded RFC 4648 base64url for Gmail's `raw` field. */
export const encodeBase64Url = (value: string): string =>
  encodeBase64Bytes(textEncoder.encode(value))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll(/=+$/gu, '');

const encodeHeaderWord = (value: string): string => {
  if (!NON_ASCII_RE.test(value)) {
    return value;
  }

  const encodedWords: string[] = [];
  let chunkBytes: number[] = [];

  for (const character of value) {
    const bytes = textEncoder.encode(character);

    if (chunkBytes.length > 0 && chunkBytes.length + bytes.length > MAX_RFC2047_CHUNK_BYTES) {
      encodedWords.push(`=?UTF-8?B?${encodeBase64Bytes(new Uint8Array(chunkBytes))}?=`);
      chunkBytes = [];
    }

    for (const byte of bytes) {
      chunkBytes.push(byte);
    }
  }

  if (chunkBytes.length > 0) {
    encodedWords.push(`=?UTF-8?B?${encodeBase64Bytes(new Uint8Array(chunkBytes))}?=`);
  }

  return encodedWords.join('\r\n ');
};

const encodeMailboxHeader = (value: string): string => {
  if (!NON_ASCII_RE.test(value)) {
    return value;
  }

  const mailbox = /^(?<display>.+?)\s*<(?<address>[^<>]+)>$/u.exec(value)?.groups;

  if (mailbox === undefined) {
    return encodeHeaderWord(value);
  }

  const display = (mailbox['display'] ?? '').trim();
  const address = (mailbox['address'] ?? '').trim();

  return `${encodeHeaderWord(display)} <${address}>`;
};

const assertCleanHeader = (name: string, value: string): Effect.Effect<string, MailFailed> =>
  hasForbiddenHeaderChar(value)
    ? Effect.fail(new MailFailed({ cause: `Rejected CR/LF or NUL in email header ${name}` }))
    : Effect.succeed(value);

/** Normalizes PEM private keys stored with escaped `\n` sequences in single-line secrets. */
export const normalizePemPrivateKey = (pem: string): string =>
  pem
    .trim()
    .replaceAll(String.raw`\n`, '\n')
    .replaceAll('\r\n', '\n');

export interface MimeMessageInput {
  readonly boundary?: string | undefined;
  readonly from: string;
  readonly html: string;
  readonly replyTo?: string | undefined;
  readonly subject: string;
  readonly text: string;
  readonly to: string;
}

/**
 * Builds an RFC 5322 `multipart/alternative` message (UTF-8 base64 plain text
 * and HTML parts with RFC 2047 UTF-8 subject encoding).
 */
export const buildRawMimeMessage = (input: MimeMessageInput): Effect.Effect<string, MailFailed> =>
  Effect.gen(function* buildRawMimeMessage() {
    const from = yield* assertCleanHeader('From', input.from);
    const to = yield* assertCleanHeader('To', input.to);
    const subject = yield* assertCleanHeader('Subject', input.subject);
    const replyTo =
      input.replyTo === undefined ? undefined : yield* assertCleanHeader('Reply-To', input.replyTo);

    const boundary = input.boundary ?? `lpst-${SecureRandom.uuidV4Unsafe().replaceAll('-', '')}`;

    if (!SAFE_BOUNDARY_RE.test(boundary)) {
      return yield* new MailFailed({ cause: 'Invalid MIME boundary' });
    }

    const headers: string[] = [
      `From: ${encodeMailboxHeader(from)}`,
      `To: ${to}`,
      ...(replyTo === undefined ? [] : [`Reply-To: ${replyTo}`]),
      `Subject: ${encodeHeaderWord(subject)}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
    ];

    const plainBody = wrapBase64(encodeBase64Bytes(textEncoder.encode(input.text)));
    const htmlBody = wrapBase64(encodeBase64Bytes(textEncoder.encode(input.html)));

    return [
      ...headers,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      plainBody,
      `--${boundary}`,
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: base64',
      '',
      htmlBody,
      `--${boundary}--`,
      '',
    ].join('\r\n');
  });

export interface GmailMailerConfig {
  /** GCP Service Account `client_email`. */
  readonly clientEmail: string;
  /** RFC 5322 `From` header (defaults to `senderEmail`). */
  readonly from?: string | undefined;
  /** PKCS #8 RSA private key PEM for the GCP Service Account. */
  readonly privateKey: Redacted.Redacted<string>;
  /** Optional `private_key_id` sent as JWT `kid`. */
  readonly privateKeyId?: string | undefined;
  /** Google Workspace mailbox impersonated via Domain-Wide Delegation (`sub`). */
  readonly senderEmail: string;
  /** Optional OAuth2 token URL override (for testing). */
  readonly tokenUrl?: string | undefined;
}

const buildServiceAccountConfig = (
  config: GmailMailerConfig,
  privateKey: Redacted.Redacted<string>
): ServiceAccountKeyConfig => {
  const base = {
    clientEmail: config.clientEmail,
    privateKey,
    scopes: [GMAIL_SEND_SCOPE],
    subject: config.senderEmail,
  };

  if (
    config.privateKeyId !== undefined &&
    config.privateKeyId !== '' &&
    config.tokenUrl !== undefined
  ) {
    return { ...base, privateKeyId: config.privateKeyId, tokenUrl: config.tokenUrl };
  }

  if (config.privateKeyId !== undefined && config.privateKeyId !== '') {
    return { ...base, privateKeyId: config.privateKeyId };
  }

  if (config.tokenUrl !== undefined) {
    return { ...base, tokenUrl: config.tokenUrl };
  }

  return base;
};

/**
 * Constructs a `Mailer` layer sending through `@distilled.cloud/gcp/gmail_v1`
 * authenticated with a Google Workspace Service Account (`fromServiceAccountKey`).
 * Uses the ambient `HttpClient` when provided, otherwise `FetchHttpClient.layer`.
 */
export const makeGmailMailerLayer = (config: GmailMailerConfig): Layer.Layer<Mailer> =>
  Layer.effect(
    Mailer,
    Effect.gen(function* makeGmailMailer() {
      const normalizedKey = Redacted.make(
        normalizePemPrivateKey(Redacted.value(config.privateKey))
      );
      const credentialsLayer = fromServiceAccountKey(
        buildServiceAccountConfig(config, normalizedKey)
      );

      const ambientHttp = yield* Effect.serviceOption(HttpClient.HttpClient);
      const httpLayer = Option.isSome(ambientHttp)
        ? Layer.succeed(HttpClient.HttpClient, ambientHttp.value)
        : FetchHttpClient.layer;

      const gcpLayer = Layer.mergeAll(credentialsLayer, httpLayer);
      const fromHeader =
        config.from !== undefined && config.from.trim() !== ''
          ? config.from.trim()
          : config.senderEmail;

      return {
        send: ({ email, replyTo, to }) =>
          withMailTimeout(
            buildRawMimeMessage({
              from: fromHeader,
              html: email.html,
              replyTo,
              subject: email.subject,
              text: email.text,
              to,
            }).pipe(
              Effect.flatMap((mime) =>
                sendUsersMessages({
                  raw: encodeBase64Url(mime),
                  userId: 'me',
                }).pipe(
                  Effect.provide(gcpLayer),
                  Effect.mapBoth({
                    onFailure: (cause) => new MailFailed({ cause }),
                    onSuccess: (sent) => sent.id ?? 'sent',
                  })
                )
              )
            )
          ),
      };
    })
  );

/** Production `Mailer` configured from Worker secrets / environment variables. */
export const MailerLive = Layer.unwrap(
  Effect.gen(function* MailerLive() {
    const clientEmail = yield* Config.NonEmptyString('GMAIL_SERVICE_ACCOUNT_EMAIL');
    const privateKey = yield* Config.Redacted('GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY');
    const privateKeyId = yield* Config.option(
      Config.String('GMAIL_SERVICE_ACCOUNT_PRIVATE_KEY_ID')
    );
    const senderEmail = yield* Config.NonEmptyString('GMAIL_SENDER_EMAIL');
    const from = yield* Config.option(Config.String('MAIL_FROM'));

    return makeGmailMailerLayer({
      clientEmail: clientEmail.trim(),
      from: Option.getOrUndefined(from),
      privateKey,
      privateKeyId: Option.getOrUndefined(privateKeyId)?.trim(),
      senderEmail: senderEmail.trim(),
    });
  })
);
