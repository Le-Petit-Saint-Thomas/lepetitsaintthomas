import { spawn } from 'node:child_process';
import { randomBytes, createHash } from 'node:crypto';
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
import { createRequire } from 'node:module';
import { isIPv4 } from 'node:net';
import nodePath from 'node:path';
import { pathToFileURL } from 'node:url';

const workspacePackage = new URL('../../../package.json', import.meta.url);

const require = createRequire(
  existsSync(workspacePackage) ? workspacePackage : '/app/package.json'
);

const { io } = require('socket.io-client');
const failure = (message = 'Kuma configuration failed') => new Error(message);

const atomic = (file, value) => {
  if (existsSync(file) && lstatSync(file).isSymbolicLink()) {
    throw failure('Unsafe manifest');
  }

  const temp = `${file}.${randomBytes(8).toString('hex')}`;
  writeFileSync(temp, `${JSON.stringify(value)}\n`, {
    flag: 'wx',
    mode: 0o600,
  });
  renameSync(temp, file);
};

const canonical = (value) => {
  if (Array.isArray(value)) {
    return value.map(canonical);
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.keys(value)
        .toSorted()
        .map((k) => [k, canonical(value[k])])
    );
  }

  return value;
};

const acquireLock = async (file) => {
  // The helper owns a kernel lock while this process keeps its stdin open.
  // Process/container death closes that pipe and releases the lock; no stale marker is reclaimed.
  const fd = openSync(
    file,
    constants.O_CREAT | constants.O_RDWR | constants.O_NOFOLLOW,
    0o600
  );

  let child;

  try {
    if (!fstatSync(fd).isFile()) {
      throw failure('Unsafe configuration lock');
    }

    const options = { stdio: ['pipe', 'pipe', 'ignore', fd] };

    if (process.platform === 'linux') {
      child = spawn(
        'sh',
        [
          '-c',
          String.raw`flock -n 3 || exit 1; printf "locked\n"; cat >/dev/null`,
        ],
        options
      );
    } else if (process.platform === 'darwin') {
      child = spawn(
        'python3',
        [
          '-c',
          'import fcntl,sys; fcntl.flock(3,fcntl.LOCK_EX|fcntl.LOCK_NB); print("locked",flush=True); sys.stdin.buffer.read()',
        ],
        options
      );
    } else {
      throw failure('Unsupported configuration lock platform');
    }
  } finally {
    closeSync(fd);
  }

  child.stdin.on('error', () => {
    // Closing the lock owner's pipe during cleanup can emit an expected EPIPE.
  });

  const closed = new Promise((resolve) => {
    child.once('close', resolve);
  });

  try {
    await new Promise((resolve, reject) => {
      child.stdout.once('data', (b) =>
        b.toString().startsWith('locked\n')
          ? resolve()
          : reject(failure('Managed configuration is locked'))
      );
      child.once('error', () =>
        reject(failure('Managed configuration is locked'))
      );
      child.once('exit', () =>
        reject(failure('Managed configuration is locked'))
      );
    });
  } catch (error) {
    child.stdin.destroy();
    child.kill();
    await closed;
    throw error;
  }

  return async () => {
    child.stdin.end();
    await closed;
  };
};

// Socket.IO events and acknowledgements expose callbacks; these bridges retain their timeouts.
const once = (socket, name) =>
  new Promise((resolve, reject) => {
    let timer = null;

    const handler = (v) => {
      clearTimeout(timer);
      resolve(v);
    };

    timer = setTimeout(() => {
      socket.off(name, handler);
      reject(failure('Kuma protocol timeout'));
    }, 15_000);
    socket.once(name, handler);
  });

const ack = (socket, name, ...args) =>
  new Promise((resolve, reject) => {
    socket.timeout(15_000).emit(name, ...args, (error, value) => {
      if (error) {
        reject(failure(`Kuma protocol timeout: ${name}`));
      } else {
        resolve(value);
      }
    });
  });

const checked = async (socket, name, ...args) => {
  const result = await ack(socket, name, ...args);

  if (result?.ok !== true) {
    throw failure(`Kuma ${name} rejected`);
  }

  return result;
};

const validateReconciliationInput = (url, definitions, credentials) => {
  const endpoint = new URL(url);

  if (
    endpoint.protocol !== 'http:' ||
    !['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname) ||
    endpoint.username ||
    endpoint.password
  ) {
    throw failure('Use a private loopback connection');
  }

  if (
    credentials.username !== 'maxime' ||
    typeof credentials.password !== 'string' ||
    credentials.password.length < 12 ||
    !isIPv4(credentials.productionIpv4)
  ) {
    throw failure('Invalid private credentials');
  }

  if (
    Boolean(credentials.telegram?.botToken) !==
    Boolean(credentials.telegram?.chatId)
  ) {
    throw failure('Incomplete Telegram credentials');
  }

  const seen = new Set();

  for (const d of definitions) {
    if (
      !d.key ||
      seen.has(d.key) ||
      !d.name?.startsWith('[LPST] ') ||
      !['http', 'port', 'push'].includes(d.type)
    ) {
      throw failure('Invalid managed definitions');
    }

    seen.add(d.key);
  }
};

const authenticateKuma = async (socket, credentials) => {
  const connected = once(socket, 'connect');
  const protocolReady = once(socket, 'loginRequired');
  socket.connect();
  await connected;
  await protocolReady;
  const needSetup = await ack(socket, 'needSetup');

  if (needSetup === true) {
    await checked(socket, 'setup', credentials.username, credentials.password);
  } else if (needSetup !== false) {
    throw failure('Unknown ownership state');
  }

  const list = once(socket, 'monitorList');
  const notificationsEvent = once(socket, 'notificationList');
  // Handle rejected login without leaving event promises/timers pending.
  list.catch(() => {
    // The authentication error below owns reporting; observe this pending event rejection.
  });
  notificationsEvent.catch(() => {
    // The authentication error below owns reporting; observe this pending event rejection.
  });

  const loggedIn = await ack(socket, 'login', {
    password: credentials.password,
    token: credentials.totp,
    username: credentials.username,
  });

  if (loggedIn?.tokenRequired) {
    throw failure('Kuma authentication requires current MFA');
  }

  if (loggedIn?.ok !== true) {
    throw failure('Kuma authentication failed');
  }

  const monitors = await list;
  const notifications = await notificationsEvent;

  return { monitors, notifications };
};

const reconcileNotifications = async (
  socket,
  credentials,
  manifest,
  manifestFile,
  initialNotifications
) => {
  let notifications = initialNotifications;
  const reserved = notifications.filter((n) => n.name === '[LPST] Telegram');
  let { notificationId } = manifest;

  if (notificationId && !notifications.some((n) => n.id === notificationId)) {
    throw failure('Managed notification is missing');
  }

  if (!notificationId) {
    if (reserved.length > 1) {
      throw failure('Ambiguous managed notification');
    }

    notificationId = reserved[0]?.id;
  }

  if (credentials.telegram) {
    const updatedNotifications = once(socket, 'notificationList');
    updatedNotifications.catch(() => {
      // A failed acknowledgement owns reporting before the event promise is awaited.
    });

    const result = await checked(
      socket,
      'addNotification',
      {
        active: true,
        applyExisting: false,
        isDefault: false,
        name: '[LPST] Telegram',
        telegramBotToken: credentials.telegram.botToken,
        telegramChatID: String(credentials.telegram.chatId),
        telegramProtectContent: true,
        telegramSendSilently: false,
        type: 'telegram',
      },
      notificationId ?? null
    );

    notificationId = result.id;
    notifications = await updatedNotifications;
    manifest.notificationId = notificationId;
    atomic(manifestFile, manifest);
  }

  return { notificationId, notifications };
};

const reconcileMonitors = async (
  socket,
  definitions,
  credentials,
  manifest,
  manifestFile,
  initialMonitors,
  notificationId
) => {
  let monitors = initialMonitors;
  let pushToken;

  for (const definition of definitions) {
    let id = manifest.monitorIds[definition.key];

    if (id && !monitors[id]) {
      id = undefined;
    }

    if (!id) {
      const matches = Object.values(monitors).filter(
        (m) => m.name === definition.name
      );

      if (matches.length > 1) {
        throw failure('Ambiguous managed monitor');
      }

      id = matches[0]?.id;
    }

    let previous = {};

    if (id) {
      const result = await checked(socket, 'getMonitor', id);
      previous = result.monitor;
    }

    const payload = {
      ...previous,
      accepted_statuscodes: ['200-299'],
      conditions: [],
      domainExpiryNotification: false,
      expiryNotification: false,
      ignoreTls: false,
      interval: 60,
      kafkaProducerBrokers: [],
      kafkaProducerSaslOptions: {},
      maxredirects: 10,
      maxretries: 2,
      method: 'GET',
      notificationIDList: { ...previous.notificationIDList },
      parent: null,
      rabbitmqNodes: [],
      resendInterval: 0,
      retryInterval: 60,
      saveErrorResponse: false,
      saveResponse: false,
      timeout: 10,
      upsideDown: false,
      weight: 2000,
      ...definition,
    };

    delete payload.key;
    delete payload.path;
    delete payload.pathName;
    delete payload.childrenIDs;
    delete payload.forceInactive;

    if (definition.type === 'port') {
      payload.hostname = credentials.productionIpv4;
    }

    if (definition.type === 'push') {
      payload.interval = 180;
      payload.maxretries = 0;
      payload.pushToken = previous.pushToken || randomBytes(20).toString('hex');
      ({ pushToken } = payload);
    }

    if (notificationId) {
      payload.notificationIDList[notificationId] = true;
    }

    if (id) {
      payload.id = id;
      await checked(socket, 'editMonitor', payload);
    } else {
      delete payload.id;
      const added = await checked(socket, 'add', payload);
      ({ monitorID: id } = added);
    }

    manifest.monitorIds[definition.key] = id;
    atomic(manifestFile, manifest);
    // Refresh server state for interrupted-add/name recovery. IDs are already durable.
    const refreshed = once(socket, 'monitorList');
    await checked(socket, 'getMonitorList');
    monitors = await refreshed;
  }

  if (!pushToken) {
    throw failure('Host push definition missing');
  }

  return pushToken;
};

export const reconcileKuma = async ({
  url,
  definitions,
  manifestFile,
  credentials,
}) => {
  validateReconciliationInput(url, definitions, credentials);
  mkdirSync(nodePath.dirname(manifestFile), { mode: 0o700, recursive: true });

  if (existsSync(manifestFile) && !lstatSync(manifestFile).isFile()) {
    throw failure('Unsafe manifest');
  }

  const releaseLock = await acquireLock(`${manifestFile}.lock`);
  let socket;

  try {
    const manifest = existsSync(manifestFile)
      ? JSON.parse(readFileSync(manifestFile, 'utf-8'))
      : { monitorIds: {} };

    if (!manifest.monitorIds || typeof manifest.monitorIds !== 'object') {
      throw failure('Invalid manifest');
    }

    socket = io(url, {
      autoConnect: false,
      reconnection: false,
      timeout: 15_000,
      transports: ['websocket'],
    });
    const session = await authenticateKuma(socket, credentials);

    const { notificationId, notifications } = await reconcileNotifications(
      socket,
      credentials,
      manifest,
      manifestFile,
      session.notifications
    );

    const pushToken = await reconcileMonitors(
      socket,
      definitions,
      credentials,
      manifest,
      manifestFile,
      session.monitors,
      notificationId
    );

    const effectiveMonitors = [];

    for (const definition of definitions) {
      const result = await checked(
        socket,
        'getMonitor',
        manifest.monitorIds[definition.key]
      );

      effectiveMonitors.push(result.monitor);
    }

    const notification =
      notifications.find((n) => n.id === notificationId) ?? null;

    manifest.configurationSha256 = createHash('sha256')
      .update(
        JSON.stringify(
          canonical({
            monitors: effectiveMonitors,
            notification,
          })
        )
      )
      .digest('hex');
    atomic(manifestFile, manifest);

    return {
      monitorIds: manifest.monitorIds,
      notificationId,
      ownerReady: true,
      pushUrl: `https://monitoring.lepetitsaintthomas.com/api/push/${pushToken}`,
    };
  } finally {
    socket?.disconnect();
    await releaseLock();
  }
};

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(nodePath.resolve(process.argv[1])).href
) {
  try {
    const args = process.argv.slice(2);

    const get = (name) => {
      const n = args.indexOf(name);

      if (n === -1 || !args[n + 1]) {
        throw failure('Invalid configure invocation');
      }

      return args[n + 1];
    };

    let input = '';

    for await (const chunk of process.stdin) {
      input += chunk;

      if (input.length > 32_768) {
        throw failure('Private input is too large');
      }
    }

    const result = await reconcileKuma({
      credentials: JSON.parse(input),
      definitions: JSON.parse(readFileSync(get('--definitions'), 'utf-8')),
      manifestFile: get('--manifest'),
      url: get('--url'),
    });

    process.stdout.write(`${JSON.stringify(result)}\n`);
  } catch {
    process.stderr.write(
      'Kuma configuration failed; check private authentication and protocol diagnostics\n'
    );
    process.exitCode = 1;
  }
}
