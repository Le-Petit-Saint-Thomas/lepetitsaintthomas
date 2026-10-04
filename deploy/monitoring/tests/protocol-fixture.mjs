import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const require = createRequire(
  new URL('../../../infra/package.json', import.meta.url),
);
const { io } = require('socket.io-client');
export const fixturePassword = 'Fixture-long-unique-Password-384!';
export const toolsImage =
  process.env.LPST_MONITORING_TEST_IMAGE || 'lpst-kuma-tools';
export function ack(socket, name, ...args) {
  return new Promise((resolve, reject) =>
    socket
      .timeout(15000)
      .emit(name, ...args, (error, result) =>
        error ? reject(error) : resolve(result),
      ),
  );
}
export async function login(f, password = fixturePassword) {
  const s = io(f.url, {
    autoConnect: false,
    transports: ['websocket'],
    reconnection: false,
  });
  const event = (name) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error('Fixture protocol timeout: ' + name)),
        15000,
      );
      s.once(name, (result) => {
        clearTimeout(timer);
        resolve(result);
      });
    });
  const monitors = event('monitorList'),
    notifications = event('notificationList');
  const connected = event('connect'),
    ready = event('loginRequired');
  s.connect();
  await connected;
  await ready;
  assert.equal(
    (await ack(s, 'login', { username: 'maxime', password })).ok,
    true,
  );
  return { s, monitors: await monitors, notifications: await notifications };
}
