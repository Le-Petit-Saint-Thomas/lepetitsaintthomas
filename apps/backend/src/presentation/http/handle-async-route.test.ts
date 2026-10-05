import type { Server } from 'node:http';

import { handleAsyncRoute } from '@presentation/http/handle-async-route';
import type { ErrorRequestHandler } from 'express';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { sendHttpRequest, startHttpServer, stopHttpServer } from '../../test-support/http';

const handleError: ErrorRequestHandler = (error, _request, response, _next) => {
  response.status(503).json({ message: error.message });
};

describe('express 4 asynchronous route handling', () => {
  let server: Server;

  beforeEach(async () => {
    const app = express();
    app.get(
      '/reject',
      handleAsyncRoute(async () => {
        await Promise.reject(new Error('Route failed after awaiting'));
      })
    );
    app.get(
      '/respond',
      handleAsyncRoute(async (_request, response) => {
        const body = await Promise.resolve({ status: 'created' });
        return response.status(201).json(body);
      })
    );
    app.use(handleError);
    server = await startHttpServer(app);
  });

  afterEach(async () => {
    await stopHttpServer(server);
  });

  it('forwards a rejected handler promise to the error middleware', async () => {
    const response = await sendHttpRequest(server, { path: '/reject' });
    expect(response.status).toBe(503);
    expect(JSON.parse(response.body.toString())).toStrictEqual({
      message: 'Route failed after awaiting',
    });
  });

  it('keeps a successful asynchronous response intact', async () => {
    const response = await sendHttpRequest(server, { path: '/respond' });
    expect(response.status).toBe(201);
    expect(JSON.parse(response.body.toString())).toStrictEqual({ status: 'created' });
  });
});
