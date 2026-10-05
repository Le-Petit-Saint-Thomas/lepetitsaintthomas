import { once } from 'node:events';
import type { OutgoingHttpHeaders, Server, RequestOptions, IncomingHttpHeaders } from 'node:http';
import { createServer, IncomingMessage, request } from 'node:http';
import type { AddressInfo } from 'node:net';

import type { Express } from 'express';

export interface TestHttpResponse {
  body: Buffer;
  headers: IncomingHttpHeaders;
  status: number;
}

export interface TestHttpOptions {
  body?: Buffer | string;
  headers?: OutgoingHttpHeaders;
  method?: string;
  path: string;
  timeout?: number;
}

const isIncomingMessage = (value: unknown): value is IncomingMessage =>
  value instanceof IncomingMessage;

const isTcpAddress = (value: AddressInfo | string | null): value is AddressInfo =>
  value !== null && typeof value === 'object';

export const serverPort = (server: Server): number => {
  const address = server.address();
  if (!isTcpAddress(address)) {
    throw new Error('HTTP fixture is not listening on a TCP address');
  }
  return address.port;
};

export const startHttpServer = async (app: Express): Promise<Server> => {
  const server = createServer(app);
  const listening = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await listening;
  return server;
};

export const stopHttpServer = async (server: Server): Promise<void> => {
  const closed = once(server, 'close');
  server.close();
  await closed;
};

export const sendHttpRequest = async (
  server: Server,
  options: TestHttpOptions
): Promise<TestHttpResponse> => {
  const requestOptions: RequestOptions = {
    headers: { ...options.headers, Connection: 'close' },
    host: '127.0.0.1',
    method: options.method ?? 'GET',
    path: options.path,
    port: serverPort(server),
  };
  const req = request(requestOptions);
  req.setTimeout(options.timeout ?? 5000, () =>
    req.destroy(new Error('HTTP fixture request timed out'))
  );
  const incoming = once(req, 'response');
  req.end(options.body);
  const [response] = await incoming;
  if (!isIncomingMessage(response)) {
    throw new Error('HTTP fixture did not receive a response');
  }
  const chunks: Buffer[] = [];
  for await (const chunk of response) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  if (response.statusCode === undefined) {
    throw new Error('HTTP fixture response has no status');
  }
  return { body: Buffer.concat(chunks), headers: response.headers, status: response.statusCode };
};
