import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(
  new URL('../../../package.json', import.meta.url)
);

const { io } = require('socket.io-client');
export const fixturePassword = 'Fixture-long-unique-Password-384!';

export const toolsImage =
  process.env.LPST_MONITORING_TEST_IMAGE || 'lpst-kuma-tools';

// The protocol and process APIs expose callbacks; Promise bridges preserve their completion and error events.
export const ack = (socket, name, ...args) =>
  new Promise((resolve, reject) => {
    socket
      .timeout(15_000)
      .emit(name, ...args, (error, result) =>
        error
          ? reject(error instanceof Error ? error : new Error(String(error)))
          : resolve(result)
      );
  });

export const login = async (f, password = fixturePassword) => {
  const s = io(f.url, {
    autoConnect: false,
    reconnection: false,
    transports: ['websocket'],
  });

  const event = (name) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`Fixture protocol timeout: ${name}`)),
        15_000
      );

      s.once(name, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
    });

  const monitors = event('monitorList');
  const notifications = event('notificationList');
  const connected = event('connect');
  const ready = event('loginRequired');
  s.connect();
  await connected;
  await ready;

  const acknowledgment1 = await ack(s, 'login', {
    password,
    username: 'maxime',
  });

  assert.equal(acknowledgment1.ok, true);

  return { monitors: await monitors, notifications: await notifications, s };
};
