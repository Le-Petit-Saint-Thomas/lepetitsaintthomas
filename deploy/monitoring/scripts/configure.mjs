import { createRequire } from 'node:module';
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  lstatSync,
  openSync,
  closeSync,
  mkdirSync,
  fstatSync,
  constants,
} from 'node:fs';
import { spawn } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { randomBytes, createHash } from 'node:crypto';
import { isIPv4 } from 'node:net';
import { pathToFileURL } from 'node:url';
const workspacePackage = new URL(
  '../../../infra/package.json',
  import.meta.url,
);
const require = createRequire(
  existsSync(workspacePackage) ? workspacePackage : '/app/package.json',
);
const { io } = require('socket.io-client');
function failure(message = 'Kuma configuration failed') {
  return new Error(message);
}
function atomic(file, value) {
  if (existsSync(file) && lstatSync(file).isSymbolicLink())
    throw failure('Unsafe manifest');
  const temp = file + '.' + randomBytes(8).toString('hex');
  writeFileSync(temp, JSON.stringify(value) + '\n', {
    mode: 0o600,
    flag: 'wx',
  });
  renameSync(temp, file);
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(Object.keys(value).sort().map(k => [k, canonical(value[k])]));
  return value;
}
async function acquireLock(file) {
  // The helper owns a kernel lock while this process keeps its stdin open.
  // Process/container death closes that pipe and releases the lock; no stale marker is reclaimed.
  const fd = openSync(file, constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW, 0o600);
  let child;
  try {
    if (!fstatSync(fd).isFile()) throw failure('Unsafe configuration lock');
    const options = { stdio: ['pipe', 'pipe', 'ignore', fd] };
    if (process.platform === 'linux')
      child = spawn('sh', ['-c', 'flock -n 3 || exit 1; printf "locked\\n"; cat >/dev/null'], options);
    else if (process.platform === 'darwin')
      child = spawn('python3', ['-c', 'import fcntl,sys; fcntl.flock(3,fcntl.LOCK_EX|fcntl.LOCK_NB); print("locked",flush=True); sys.stdin.buffer.read()'], options);
    else throw failure('Unsupported configuration lock platform');
  } finally { closeSync(fd); }
  child.stdin.on('error', () => {});
  const closed = new Promise(resolve => child.once('close', resolve));
  try {
    await new Promise((resolve, reject) => {
      child.stdout.once('data', b => b.toString().startsWith('locked\n') ? resolve() : reject(failure('Managed configuration is locked')));
      child.once('error', () => reject(failure('Managed configuration is locked')));
      child.once('exit', () => reject(failure('Managed configuration is locked')));
    });
  } catch (error) {
    child.stdin.destroy();
    child.kill();
    await closed;
    throw error;
  }
  return async () => { child.stdin.end(); await closed; };
}
function once(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, handler);
      reject(failure('Kuma protocol timeout'));
    }, 15000);
    const handler = (v) => {
      clearTimeout(timer);
      resolve(v);
    };
    socket.once(name, handler);
  });
}
function ack(socket, name, ...args) {
  return new Promise((resolve, reject) =>
    socket.timeout(15000).emit(name, ...args, (error, value) => {
      if (error) reject(failure('Kuma protocol timeout: ' + name));
      else resolve(value);
    }),
  );
}
async function checked(socket, name, ...args) {
  const result = await ack(socket, name, ...args);
  if (result?.ok !== true) throw failure('Kuma ' + name + ' rejected');
  return result;
}
export async function reconcileKuma({
  url,
  definitions,
  manifestFile,
  credentials,
}) {
  const endpoint = new URL(url);
  if (
    endpoint.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) ||
    endpoint.username ||
    endpoint.password
  )
    throw failure('Use a private loopback connection');
  if (
    credentials.username !== 'maxime' ||
    typeof credentials.password !== 'string' ||
    credentials.password.length < 12 ||
    !isIPv4(credentials.productionIpv4)
  )
    throw failure('Invalid private credentials');
  if (
    Boolean(credentials.telegram?.botToken) !==
    Boolean(credentials.telegram?.chatId)
  )
    throw failure('Incomplete Telegram credentials');
  const seen = new Set();
  for (const d of definitions) {
    if (
      !d.key ||
      seen.has(d.key) ||
      !d.name?.startsWith('[LPST] ') ||
      !['http', 'port', 'push'].includes(d.type)
    )
      throw failure('Invalid managed definitions');
    seen.add(d.key);
  }
  mkdirSync(dirname(manifestFile), { recursive: true, mode: 0o700 });
  if (existsSync(manifestFile) && !lstatSync(manifestFile).isFile())
    throw failure('Unsafe manifest');
  const releaseLock = await acquireLock(manifestFile + '.lock');
  let socket;
  try {
    const manifest = existsSync(manifestFile)
      ? JSON.parse(readFileSync(manifestFile, 'utf8'))
      : { monitorIds: {} };
    if (!manifest.monitorIds || typeof manifest.monitorIds !== 'object')
      throw failure('Invalid manifest');
    socket = io(url, {
      autoConnect: false,
      transports: ['websocket'],
      reconnection: false,
      timeout: 15000,
    });
    const connected = once(socket, 'connect'),
      protocolReady = once(socket, 'loginRequired');
    socket.connect();
    await connected;
    await protocolReady;
    const needSetup = await ack(socket, 'needSetup');
    if (needSetup === true)
      await checked(
        socket,
        'setup',
        credentials.username,
        credentials.password,
      );
    else if (needSetup !== false) throw failure('Unknown ownership state');
    const list = once(socket, 'monitorList'),
      notificationsEvent = once(socket, 'notificationList');
    // Handle rejected login without leaving event promises/timers pending.
    list.catch(() => {});
    notificationsEvent.catch(() => {});
    const loggedIn = await ack(socket, 'login', {
      username: credentials.username,
      password: credentials.password,
      token: credentials.totp,
    });
    if (loggedIn?.tokenRequired)
      throw failure('Kuma authentication requires current MFA');
    if (loggedIn?.ok !== true) throw failure('Kuma authentication failed');
    let monitors = await list;
    let notifications = await notificationsEvent;
    const reserved = notifications.filter((n) => n.name === '[LPST] Telegram');
    let notificationId = manifest.notificationId;
    if (notificationId && !notifications.some((n) => n.id === notificationId))
      throw failure('Managed notification is missing');
    if (!notificationId) {
      if (reserved.length > 1) throw failure('Ambiguous managed notification');
      notificationId = reserved[0]?.id;
    }
    if (credentials.telegram) {
      const updatedNotifications = once(socket, 'notificationList');
      updatedNotifications.catch(() => {});
      const result = await checked(
        socket,
        'addNotification',
        {
          name: '[LPST] Telegram',
          type: 'telegram',
          isDefault: false,
          active: true,
          applyExisting: false,
          telegramBotToken: credentials.telegram.botToken,
          telegramChatID: String(credentials.telegram.chatId),
          telegramSendSilently: false,
          telegramProtectContent: true,
        },
        notificationId ?? null,
      );
      notificationId = result.id;
      notifications = await updatedNotifications;
      manifest.notificationId = notificationId;
      atomic(manifestFile, manifest);
    }
    let pushToken;
    for (const definition of definitions) {
      let id = manifest.monitorIds[definition.key];
      if (id && !monitors[id]) id = undefined;
      if (!id) {
        const matches = Object.values(monitors).filter(
          (m) => m.name === definition.name,
        );
        if (matches.length > 1) throw failure('Ambiguous managed monitor');
        id = matches[0]?.id;
      }
      const previous = id
        ? (await checked(socket, 'getMonitor', id)).monitor
        : {};
      const payload = {
        ...previous,
        parent: null,
        method: 'GET',
        interval: 60,
        retryInterval: 60,
        maxretries: 2,
        resendInterval: 0,
        timeout: 10,
        maxredirects: 10,
        weight: 2000,
        accepted_statuscodes: ['200-299'],
        notificationIDList: { ...(previous.notificationIDList ?? {}) },
        ignoreTls: false,
        expiryNotification: false,
        domainExpiryNotification: false,
        upsideDown: false,
        saveResponse: false,
        saveErrorResponse: false,
        conditions: [],
        kafkaProducerBrokers: [],
        kafkaProducerSaslOptions: {},
        rabbitmqNodes: [],
        ...definition,
      };
      delete payload.key;
      delete payload.path;
      delete payload.pathName;
      delete payload.childrenIDs;
      delete payload.forceInactive;
      if (definition.type === 'port')
        payload.hostname = credentials.productionIpv4;
      if (definition.type === 'push') {
        payload.interval = 180;
        payload.maxretries = 0;
        payload.pushToken =
          previous.pushToken || randomBytes(20).toString('hex');
        pushToken = payload.pushToken;
      }
      if (notificationId) payload.notificationIDList[notificationId] = true;
      if (id) {
        payload.id = id;
        await checked(socket, 'editMonitor', payload);
      } else {
        delete payload.id;
        id = (await checked(socket, 'add', payload)).monitorID;
      }
      manifest.monitorIds[definition.key] = id;
      atomic(manifestFile, manifest);
      // Refresh server state for interrupted-add/name recovery. IDs are already durable.
      const refreshed = once(socket, 'monitorList');
      await checked(socket, 'getMonitorList');
      monitors = await refreshed;
    }
    if (!pushToken) throw failure('Host push definition missing');
    const effectiveMonitors = [];
    for (const definition of definitions)
      effectiveMonitors.push((await checked(socket, 'getMonitor', manifest.monitorIds[definition.key])).monitor);
    const notification = notifications.find(n => n.id === notificationId) ?? null;
    manifest.configurationSha256 = createHash('sha256').update(JSON.stringify(canonical({
      monitors: effectiveMonitors, notification,
    }))).digest('hex');
    atomic(manifestFile, manifest);
    return {
      pushUrl:
        'https://monitoring.lepetitsaintthomas.com/api/push/' + pushToken,
      monitorIds: manifest.monitorIds,
      notificationId,
      ownerReady: true,
    };
  } finally {
    socket?.disconnect();
    await releaseLock();
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  try {
    const args = process.argv.slice(2);
    const get = (name) => {
      const n = args.indexOf(name);
      if (n < 0 || !args[n + 1]) throw failure('Invalid configure invocation');
      return args[n + 1];
    };
    let input = '';
    for await (const chunk of process.stdin) {
      input += chunk;
      if (input.length > 32768) throw failure('Private input is too large');
    }
    const result = await reconcileKuma({
      url: get('--url'),
      definitions: JSON.parse(readFileSync(get('--definitions'), 'utf8')),
      manifestFile: get('--manifest'),
      credentials: JSON.parse(input),
    });
    process.stdout.write(JSON.stringify(result) + '\n');
  } catch {
    process.stderr.write(
      'Kuma configuration failed; check private authentication and protocol diagnostics\n',
    );
    process.exitCode = 1;
  }
}
