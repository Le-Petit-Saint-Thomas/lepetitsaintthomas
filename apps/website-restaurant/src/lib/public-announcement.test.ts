import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { promisify } from 'node:util';

import { afterAll, beforeAll, test } from 'vitest';

import { getPublicAnnouncement } from './public-announcement';

const server = createServer((request, response) => {
  response.setHeader('Content-Type', 'application/json');
  switch (request.url) {
    case '/active/announcement/public': {
      response.end(
        JSON.stringify({
          active: true,
          content: '<p>Welcome</p>',
          title: 'News',
        })
      );
      break;
    }
    case '/inactive/announcement/public': {
      response.end('{"active":false}');
      break;
    }
    case '/invalid/announcement/public': {
      response.end('{"active":"true","title":123}');
      break;
    }
    case '/stalled/announcement/public': {
      break;
    }
    default: {
      response.statusCode = 503;
      response.end('{"error":"Unavailable"}');
    }
  }
});

let origin: string;
beforeAll(async () => {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  // SAFETY: This listening TCP server was bound to a numeric port, not a socket.
  const address = server.address() as AddressInfo;
  origin = `http://127.0.0.1:${address.port}`;
});
afterAll(async () => {
  server.closeAllConnections();
  await promisify(server.close.bind(server))();
});

test('loads the active public announcement for the initial page response', async () => {
  assert.deepEqual(await getPublicAnnouncement(`${origin}/active`), {
    active: true,
    content: '<p>Welcome</p>',
    title: 'News',
  });
});

test.each(['inactive', 'invalid', 'unavailable'])(
  '%s announcements leave the restaurant page available',
  async (path) => {
    assert.deepEqual(await getPublicAnnouncement(`${origin}/${path}`), {
      active: false,
    });
  }
);

test('a stalled announcement cannot block the initial response indefinitely', async () => {
  const started = performance.now();
  assert.deepEqual(await getPublicAnnouncement(`${origin}/stalled`), {
    active: false,
  });
  assert.ok(performance.now() - started < 2500);
}, 4000);
