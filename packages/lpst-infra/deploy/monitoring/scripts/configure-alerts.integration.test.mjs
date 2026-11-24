import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import nodePath from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

import { test } from 'vitest';

import {
  login,
  ack,
  fixturePassword,
} from '../test-support/protocol-fixture.mjs';
import {
  startKumaFixture,
  stopKumaFixture,
  docker,
  image,
} from '../test-support/runtime-fixture.mjs';
import { reconcileKuma } from './configure.mjs';

const { join } = nodePath;

const until = async (predicate, seconds) => {
  const end = Date.now() + seconds * 1000;

  while (Date.now() < end) {
    if (await predicate()) {
      return;
    }

    await delay(1000);
  }

  throw new Error('Expected alert transition did not arrive');
};

test(
  'real DOWN and recovery notifications include the 180-second lost-pulse contract',
  { timeout: 300_000 },
  async () => {
    const f = await startKumaFixture();
    const receiver = `lpst-kuma-receiver-${randomUUID()}`;
    let session;

    try {
      const server = `const http=require('http');let up=true,events=[];http.createServer(async(req,res)=>{let body='';for await(const chunk of req)body+=chunk;if(req.url==='/notify'){events.push(JSON.parse(body));res.end('ok');}else if(req.url==='/events'){res.setHeader('content-type','application/json');res.end(JSON.stringify(events));}else if(req.url==='/down'){up=false;res.end('ok');}else if(req.url==='/up'){up=true;res.end('ok');}else{res.statusCode=up?200:503;res.end('fixture');}}).listen(4000,'0.0.0.0');`;
      docker(
        'run',
        '-d',
        '--platform',
        'linux/amd64',
        '--network',
        f.network,
        '--name',
        receiver,
        '--entrypoint',
        'node',
        image,
        '-e',
        server
      );

      const local = (path) =>
        docker(
          'exec',
          receiver,
          'node',
          '-e',
          `fetch('http://127.0.0.1:4000${path}').then(r=>r.text()).then(x=>process.stdout.write(x))`
        );

      const definitions = JSON.parse(
        readFileSync(new URL('../monitors.json', import.meta.url), 'utf-8')
      );

      const configured = await reconcileKuma({
        credentials: {
          password: fixturePassword,
          productionIpv4: '203.0.113.10',
          username: 'maxime',
        },
        definitions,
        manifestFile: join(f.root, 'managed.json'),
        url: f.url,
      });

      session = await login(f);

      for (const d of definitions) {
        if (d.type !== 'push') {
          await ack(session.s, 'pauseMonitor', configured.monitorIds[d.key]);
        }
      }

      const notification = await ack(
        session.s,
        'addNotification',
        {
          active: true,
          applyExisting: false,
          isDefault: false,
          name: 'Isolated recording receiver',
          type: 'webhook',
          webhookContentType: 'json',
          webhookURL: `http://${receiver}:4000/notify`,
        },
        null
      );

      assert.equal(notification.ok, true);

      const acknowledgment1 = await ack(
        session.s,
        'getMonitor',
        configured.monitorIds['host-health']
      );

      const push = acknowledgment1.monitor;
      await ack(session.s, 'editMonitor', {
        ...push,
        notificationIDList: { [notification.id]: true },
      });

      const pulse = async (status) => {
        const response = await fetch(
          `${f.url}/api/push/${push.pushToken}?status=${status}&msg=fixture`
        );

        const awaitedResult1 = await response.json();
        assert.equal(awaitedResult1.ok, true);
      };

      await pulse('up');
      await pulse('down');
      const events = () => JSON.parse(local('/events'));

      const received = (id, status) =>
        events().some(
          (e) => e.monitor?.id === id && e.heartbeat?.status === status
        );

      await until(() => received(push.id, 0), 15);
      await pulse('up');
      await until(() => received(push.id, 1), 15);
      const lastPulse = Date.now();

      // HTTP retry transitions run while the real 180-second push deadline elapses.
      const added = await ack(session.s, 'add', {
        accepted_statuscodes: ['200'],
        conditions: [],
        interval: 20,
        kafkaProducerBrokers: [],
        kafkaProducerSaslOptions: {},
        maxretries: 2,
        name: 'Isolated failure fixture',
        notificationIDList: { [notification.id]: true },
        rabbitmqNodes: [],
        retryInterval: 20,
        timeout: 5,
        type: 'http',
        url: `http://${receiver}:4000/health`,
      });

      assert.equal(added.ok, true);
      await delay(1500);
      local('/down');
      await until(() => received(added.monitorID, 0), 90);
      local('/up');
      await until(() => received(added.monitorID, 1), 35);

      const initialDowns = events().filter(
        (e) => e.monitor?.id === push.id && e.heartbeat?.status === 0
      ).length;

      await until(
        () =>
          events().filter(
            (e) => e.monitor?.id === push.id && e.heartbeat?.status === 0
          ).length > initialDowns,
        210
      );
      assert.ok(
        Date.now() - lastPulse >= 179_000,
        'the production push definition must keep its three-minute deadline'
      );

      const count = events().filter(
        (e) => e.monitor?.id === push.id && e.heartbeat?.status === 1
      ).length;

      await pulse('up');
      await until(
        () =>
          events().filter(
            (e) => e.monitor?.id === push.id && e.heartbeat?.status === 1
          ).length > count,
        15
      );
    } finally {
      session?.s.disconnect();
      docker('rm', '-f', receiver);
      await stopKumaFixture(f);
    }
  }
);
