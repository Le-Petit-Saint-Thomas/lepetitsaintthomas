import { Effect, Exit, Layer, Redacted } from 'effect';
import { HttpClient, HttpClientResponse } from 'effect/http';
import type { HttpBody } from 'effect/http';
import { describe, expect, test } from 'vitest';

import {
  buildRawMimeMessage,
  encodeBase64Url,
  GMAIL_SEND_SCOPE,
  Mailer,
  makeGmailMailerLayer,
  normalizePemPrivateKey,
} from '#mail/mailer.ts';

const decodeBase64Url = (value: string): string => {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(`${padded}${'='.repeat(padLen)}`);
  const bytes = Uint8Array.from(binary, (char) => char.codePointAt(0) ?? 0);

  return new TextDecoder().decode(bytes);
};

const PEM_BEGIN = ['-----BEGIN', 'PRIVATE KEY-----'].join(' ');
const PEM_END = ['-----END', 'PRIVATE KEY-----'].join(' ');

const generateEphemeralPkcs8Pem = async (): Promise<string> => {
  const pair = await crypto.subtle.generateKey(
    {
      hash: 'SHA-256',
      modulusLength: 2048,
      name: 'RSASSA-PKCS1-v1_5',
      publicExponent: new Uint8Array([1, 0, 1]),
    },
    true,
    ['sign', 'verify']
  );

  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey));
  let binary = '';

  for (const byte of pkcs8) {
    binary += String.fromCodePoint(byte);
  }

  const base64 = btoa(binary);
  const lines = base64.match(/.{1,64}/gu) ?? [];

  return [PEM_BEGIN, ...lines, PEM_END].join('\n');
};

const extractBodyText = (body: HttpBody.HttpBody): string =>
  body._tag === 'Uint8Array' ? new TextDecoder().decode(body.body) : '';

const isJwtClaims = (
  value: unknown
): value is {
  readonly aud: string;
  readonly iss: string;
  readonly scope: string;
  readonly sub: string;
} =>
  typeof value === 'object' &&
  value !== null &&
  'iss' in value &&
  typeof value.iss === 'string' &&
  'sub' in value &&
  typeof value.sub === 'string' &&
  'scope' in value &&
  typeof value.scope === 'string' &&
  'aud' in value &&
  typeof value.aud === 'string';

const isGmailSendPayload = (value: unknown): value is { readonly raw: string } =>
  typeof value === 'object' && value !== null && 'raw' in value && typeof value.raw === 'string';

describe('Gmail REST API mailer (@distilled.cloud/gcp + Domain-Wide Delegation)', () => {
  test('builds an RFC 5322 multipart/alternative MIME message with RFC 2047 UTF-8 subject and rejects CR/LF header injection', async () => {
    const mime = await Effect.runPromise(
      buildRawMimeMessage({
        boundary: 'test-boundary',
        from: 'Le Petit Saint Thomas <contact@lepetitsaintthomas.com>',
        html: '<p>Bonjour Rémi</p>',
        replyTo: 'remi@example.com',
        subject: 'Le Petit Saint Thomas - Demande de réservation',
        text: 'Bonjour Rémi',
        to: 'guest@example.com',
      })
    );

    expect(mime).toContain('From: Le Petit Saint Thomas <contact@lepetitsaintthomas.com>\r\n');
    expect(mime).toContain('To: guest@example.com\r\n');
    expect(mime).toContain('Reply-To: remi@example.com\r\n');
    expect(mime).toContain('Subject: =?UTF-8?B?');
    expect(mime).toContain('Content-Type: multipart/alternative; boundary="test-boundary"\r\n');
    expect(mime).toContain('Content-Type: text/plain; charset="UTF-8"\r\n');
    expect(mime).toContain('Content-Type: text/html; charset="UTF-8"\r\n');

    const encoded = encodeBase64Url(mime);

    expect(encoded).not.toMatch(/[+/=]/u);
    expect(decodeBase64Url(encoded)).toBe(mime);

    const injected = await Effect.runPromiseExit(
      buildRawMimeMessage({
        from: 'contact@lepetitsaintthomas.com',
        html: '<p>x</p>',
        subject: 'Hello\r\nBcc: attacker@evil.example',
        text: 'x',
        to: 'guest@example.com',
      })
    );

    expect(Exit.isFailure(injected)).toBe(true);

    const nulHeader = await Effect.runPromiseExit(
      buildRawMimeMessage({
        from: 'contact@lepetitsaintthomas.com',
        html: '<p>x</p>',
        subject: 'Hello\u0000World',
        text: 'x',
        to: 'guest@example.com',
      })
    );

    expect(Exit.isFailure(nulHeader)).toBe(true);

    const badBoundary = await Effect.runPromiseExit(
      buildRawMimeMessage({
        boundary: 'bad"boundary\r\n',
        from: 'contact@lepetitsaintthomas.com',
        html: '<p>x</p>',
        subject: 'Hello',
        text: 'x',
        to: 'guest@example.com',
      })
    );

    expect(Exit.isFailure(badBoundary)).toBe(true);
  });

  test('folds long UTF-8 subjects into RFC 2047 encoded-words (<= 75 chars each) and encodes non-ASCII From display names', async () => {
    const longSubject =
      'Le Clos du Petit Saint Thomas - Nouveau message de Gaëtan Édouard-Montmorency (réservation été)';

    const mime = await Effect.runPromise(
      buildRawMimeMessage({
        boundary: 'fold-boundary',
        from: 'Équipe Le Petit Saint Thomas <contact@lepetitsaintthomas.com>',
        html: '<p>Bonjour</p>',
        subject: longSubject,
        text: 'Bonjour',
        to: 'guest@example.com',
      })
    );

    const [headerBlock = ''] = mime.split('\r\n\r\n');
    const subjectMatch = /(?:^|\r\n)Subject: (?<value>[\s\S]*?)(?:\r\n(?=\S)|$)/u.exec(headerBlock);
    const subjectValue = subjectMatch?.groups?.['value'] ?? '';
    const words = subjectValue.split('\r\n ');

    expect(words.length).toBeGreaterThan(1);

    for (const word of words) {
      expect(word.length).toBeLessThanOrEqual(75);
      expect(word).toMatch(/^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/u);
    }

    const decodedSubject = words
      .map((word) => {
        const b64 = word.slice('=?UTF-8?B?'.length, -'?='.length);
        const binary = atob(b64);

        return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.codePointAt(0) ?? 0));
      })
      .join('');

    expect(decodedSubject).toBe(longSubject);
    expect(headerBlock).toMatch(/^From: =\?UTF-8\?B\?[\s\S]*? <contact@lepetitsaintthomas\.com>/mu);
  });

  test('normalizes single-line escaped PEM secrets cleanly', () => {
    const singleLine = [PEM_BEGIN, 'ABC', 'DEF', PEM_END].join(String.raw`\n`);

    expect(normalizePemPrivateKey(singleLine)).toBe([PEM_BEGIN, 'ABC', 'DEF', PEM_END].join('\n'));
  });

  test('signs RS256 Domain-Wide Delegation JWT, caches the OAuth2 access token, and POSTs raw MIME to Gmail REST API', async () => {
    const pem = await generateEphemeralPkcs8Pem();
    const escapedPem = pem.replaceAll('\n', String.raw`\n`);

    const tokenCalls: string[] = [];
    const gmailCalls: { readonly auth: string; readonly body: string; readonly url: string }[] = [];

    const mockClient = HttpClient.make((request) => {
      const bodyText = extractBodyText(request.body);

      const parsedUrl = new URL(request.url);

      if (parsedUrl.href === 'https://oauth2.test/token') {
        tokenCalls.push(bodyText);

        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json({
              access_token: 'ya29.test-dwd-access-token',
              expires_in: 3600,
              token_type: 'Bearer',
            })
          )
        );
      }

      if (
        parsedUrl.origin === 'https://gmail.googleapis.com' &&
        parsedUrl.pathname === '/gmail/v1/users/me/messages/send'
      ) {
        gmailCalls.push({
          auth: request.headers['authorization'] ?? '',
          body: bodyText,
          url: parsedUrl.href,
        });

        return Effect.succeed(
          HttpClientResponse.fromWeb(
            request,
            Response.json({
              id: `gmail-msg-${gmailCalls.length}`,
              threadId: 'thread-1',
            })
          )
        );
      }

      return Effect.succeed(
        HttpClientResponse.fromWeb(
          request,
          new Response(`Unexpected URL: ${request.url}`, { status: 404 })
        )
      );
    });

    const layer = makeGmailMailerLayer({
      clientEmail: 'lpst-mailer@lpst-prod.iam.gserviceaccount.com',
      from: 'Le Petit Saint Thomas <contact@lepetitsaintthomas.com>',
      privateKey: Redacted.make(escapedPem),
      privateKeyId: 'key-id-42',
      senderEmail: 'contact@lepetitsaintthomas.com',
      tokenUrl: 'https://oauth2.test/token',
    }).pipe(Layer.provide(Layer.succeed(HttpClient.HttpClient, mockClient)));

    const receipts = await Effect.runPromise(
      Effect.gen(function* sendTwo() {
        const mailer = yield* Mailer;

        const first = yield* mailer.send({
          email: {
            html: '<p>Bienvenue</p>',
            subject: 'Réservation confirmée',
            text: 'Bienvenue',
          },
          replyTo: 'camille@example.com',
          to: 'camille@example.com',
        });

        const second = yield* mailer.send({
          email: {
            html: '<p>Merci</p>',
            subject: 'Nouvelle inscription',
            text: 'Merci',
          },
          to: 'reservation@lepetitsaintthomas.com',
        });

        return [first, second] as const;
      }).pipe(Effect.provide(layer))
    );

    expect(receipts).toEqual(['gmail-msg-1', 'gmail-msg-2']);
    // Token minted ONCE and reused across subsequent sends via @distilled.cloud/gcp refreshing cache!
    expect(tokenCalls).toHaveLength(1);
    expect(gmailCalls).toHaveLength(2);

    const tokenParams = new URLSearchParams(tokenCalls[0]);

    expect(tokenParams.get('grant_type')).toBe('urn:ietf:params:oauth:grant-type:jwt-bearer');

    const assertion = tokenParams.get('assertion') ?? '';
    const [encodedHeader, encodedClaims, encodedSig] = assertion.split('.');

    expect(encodedSig).toBeTruthy();

    const parsedHeader: unknown = JSON.parse(decodeBase64Url(encodedHeader ?? ''));
    const parsedClaims: unknown = JSON.parse(decodeBase64Url(encodedClaims ?? ''));

    expect(parsedHeader).toEqual({ alg: 'RS256', kid: 'key-id-42', typ: 'JWT' });

    if (!isJwtClaims(parsedClaims)) {
      throw new Error('Expected valid JWT claims');
    }

    expect(parsedClaims.iss).toBe('lpst-mailer@lpst-prod.iam.gserviceaccount.com');
    expect(parsedClaims.sub).toBe('contact@lepetitsaintthomas.com');
    expect(parsedClaims.scope).toBe(GMAIL_SEND_SCOPE);
    expect(parsedClaims.aud).toBe('https://oauth2.test/token');

    expect(gmailCalls[0]?.auth).toBe('Bearer ya29.test-dwd-access-token');

    const firstPayload: unknown = JSON.parse(gmailCalls[0]?.body ?? '{}');

    if (!isGmailSendPayload(firstPayload)) {
      throw new Error('Expected Gmail raw payload');
    }

    const decodedMime = decodeBase64Url(firstPayload.raw);

    expect(decodedMime).toContain('From: Le Petit Saint Thomas <contact@lepetitsaintthomas.com>');
    expect(decodedMime).toContain('To: camille@example.com');
    expect(decodedMime).toContain('Reply-To: camille@example.com');
    expect(decodedMime).toContain('Subject: =?UTF-8?B?');
  });
});
