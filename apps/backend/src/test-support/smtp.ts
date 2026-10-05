import { once } from 'node:events';
import type { AddressInfo, Socket } from 'node:net';
import net from 'node:net';

export interface CapturedMessage {
  mailFrom: string;
  rcptTo: string[];
  /** Raw RFC 5322 message (headers + body), dot-unstuffed, terminator removed. */
  data: string;
}

const isTcpAddress = (value: AddressInfo | string | null): value is AddressInfo =>
  value !== null && typeof value === 'object';

const extractAddress = (line: string): string => {
  const bracketed = line.match(/<(?<address>[^>]*)>/u);
  if (bracketed) {
    return bracketed[1];
  }
  return line.slice(line.indexOf(':') + 1).trim();
};

const unstuff = (data: string): string =>
  data
    .split('\r\n')
    .map((line) => (line.startsWith('..') ? line.slice(1) : line))
    .join('\r\n');

/**
 * Minimal in-process SMTP server (plaintext, no extensions, no auth) built on
 * node's net module — just enough of RFC 5321 for nodemailer's SMTP transport
 * to deliver messages so tests can assert on the exact bytes it produced.
 */
export class TestSmtpServer {
  readonly messages: CapturedMessage[] = [];

  private server?: net.Server;

  private sockets = new Set<Socket>();

  async start(): Promise<number> {
    const server = net.createServer((socket) => this.handleConnection(socket));
    this.server = server;
    const listening = once(server, 'listening');
    server.listen(0, '127.0.0.1');
    await listening;
    const address = server.address();
    if (!isTcpAddress(address)) {
      throw new Error('SMTP fixture has no TCP address');
    }
    return address.port;
  }

  async stop(): Promise<void> {
    for (const socket of this.sockets) {
      socket.destroy();
    }
    const { server } = this;
    if (!server) {
      return;
    }
    const closed = once(server, 'close');
    server.close();
    await closed;
  }

  reset(): void {
    this.messages.splice(0);
  }

  private handleConnection(socket: Socket): void {
    this.sockets.add(socket);
    socket.on('close', () => this.sockets.delete(socket));
    socket.setEncoding('utf-8');

    let buffer = '';
    let inData = false;
    let mailFrom = '';
    let rcptTo: string[] = [];

    const consume = (): void => {
      for (;;) {
        if (inData) {
          // Prefix with CRLF so a terminator at the very start of the payload
          // (empty body) is still found.
          const prefixed = `\r\n${buffer}`;
          const idx = prefixed.indexOf('\r\n.\r\n');
          if (idx === -1) {
            return;
          }
          const data = prefixed.slice(2, Math.max(2, idx));
          buffer = prefixed.slice(idx + 5);
          this.messages.push({ data: unstuff(data), mailFrom, rcptTo });
          mailFrom = '';
          rcptTo = [];
          inData = false;
          socket.write('250 OK: queued\r\n');
        } else {
          const eol = buffer.indexOf('\r\n');
          if (eol === -1) {
            return;
          }
          const line = buffer.slice(0, eol);
          buffer = buffer.slice(eol + 2);
          const verb = line.split(/[\s:]/u)[0].toUpperCase();
          if (verb === 'EHLO' || verb === 'HELO') {
            socket.write('250 test.local\r\n');
          } else if (verb === 'STARTTLS') {
            socket.write('502 STARTTLS not supported\r\n');
          } else if (verb === 'MAIL') {
            mailFrom = extractAddress(line);
            socket.write('250 OK\r\n');
          } else if (verb === 'RCPT') {
            rcptTo.push(extractAddress(line));
            socket.write('250 OK\r\n');
          } else if (verb === 'DATA') {
            inData = true;
            socket.write('354 End data with <CR><LF>.<CR><LF>\r\n');
          } else if (verb === 'RSET') {
            mailFrom = '';
            rcptTo = [];
            socket.write('250 OK\r\n');
          } else if (verb === 'QUIT') {
            socket.write('221 Bye\r\n');
            socket.end();
            return;
          } else {
            socket.write('250 OK\r\n');
          }
        }
      }
    };

    socket.write('220 test.local ESMTP TestSmtpServer\r\n');
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      consume();
    });
  }
}

const decodeMimeWords = (value: string): string =>
  value
    // RFC 2047: whitespace between two adjacent encoded words is not rendered.
    .replaceAll(/\?=\s+=\?/gu, '?==?')
    .replaceAll(
      /[=]\?[^?]+\?(?<encoding>[bqBQ])\?(?<text>[^?]*)\?=/gu,
      (_match, enc: string, text: string) => {
        if (enc.toLowerCase() === 'b') {
          return Buffer.from(text, 'base64').toString('utf-8');
        }
        const bytes: number[] = [];
        for (let i = 0; i < text.length; i += 1) {
          const c = text[i];
          if (c === '_') {
            bytes.push(0x20);
          } else if (c === '=' && /^[0-9A-Fa-f]{2}$/u.test(text.slice(i + 1, i + 3))) {
            bytes.push(Number.parseInt(text.slice(i + 1, i + 3), 16));
            i += 2;
          } else {
            bytes.push(c.codePointAt(0) ?? 0);
          }
        }
        return Buffer.from(bytes).toString('utf-8');
      }
    );

const splitRaw = (raw: string) => {
  const idx = raw.indexOf('\r\n\r\n');
  if (idx === -1) {
    return { body: '', headers: raw };
  }
  return { body: raw.slice(idx + 4), headers: raw.slice(0, idx) };
};

/** Header value with folding unfolded and RFC 2047 encoded words decoded. */
export const getHeader = (raw: string, name: string): string | undefined => {
  const lines = splitRaw(raw).headers.split('\r\n');
  const prefix = `${name.toLowerCase()}:`;
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].toLowerCase().startsWith(prefix)) {
      let value = lines[i].slice(prefix.length);
      while (i + 1 < lines.length && /^[ \t]/u.test(lines[i + 1])) {
        i += 1;
        value += ` ${lines[i].trim()}`;
      }
      return decodeMimeWords(value.trim());
    }
  }
  return undefined;
};

export const decodeQuotedPrintable = (input: string): string => {
  const joined = input.replaceAll('=\r\n', '');
  const bytes: number[] = [];
  for (let i = 0; i < joined.length; i += 1) {
    if (joined[i] === '=' && /^[0-9A-Fa-f]{2}$/u.test(joined.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(joined.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      bytes.push(joined.codePointAt(i) ?? 0);
    }
  }
  return Buffer.from(bytes).toString('utf-8');
};

/** Message body decoded according to its Content-Transfer-Encoding header. */
export const decodeBody = (raw: string): string => {
  const { body } = splitRaw(raw);
  const encoding = (getHeader(raw, 'Content-Transfer-Encoding') ?? '7bit').toLowerCase();
  if (encoding === 'quoted-printable') {
    return decodeQuotedPrintable(body);
  }
  if (encoding === 'base64') {
    return Buffer.from(body, 'base64').toString('utf-8');
  }
  return body;
};

/**
 * Handlers send several mails through Promise.all, so capture order is
 * nondeterministic — look messages up by recipient instead.
 */
export const findByRecipient = (
  messages: CapturedMessage[],
  recipient: string
): CapturedMessage => {
  const message = messages.find((candidate) => candidate.rcptTo.includes(recipient));
  if (!message) {
    throw new Error(`No captured message for ${recipient}`);
  }
  return message;
};

/** Points buildMailSender's env at the given in-process server port. */
export const configureMailEnv = (port: number): void => {
  process.env.MAIL_HOST = '127.0.0.1';
  process.env.MAIL_PORT = String(port);
  process.env.MAIL_SECURE = 'false';
  process.env.MAIL_REQUIRE_TLS = 'false';
  process.env.MAIL_FROM = 'no-reply@test.local';
  delete process.env.MAIL_USER;
  delete process.env.MAIL_PASS;
};
