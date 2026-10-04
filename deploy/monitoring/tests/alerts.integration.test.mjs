import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  startKumaFixture,
  stopKumaFixture,
  docker,
  image,
} from './runtime-fixture.mjs';
import { login, ack, fixturePassword } from './protocol-fixture.mjs';
import { reconcileKuma } from '../scripts/configure.mjs';
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(predicate, seconds) {
  const end = Date.now() + seconds * 1000;
  while (Date.now() < end) {
    if (await predicate()) return;
    await delay(1000);
  }
  throw new Error('Expected alert transition did not arrive');
}

test(
  'real DOWN and recovery notifications include the 180-second lost-pulse contract',
  { timeout: 300000 },
  async () => {
    const f = await startKumaFixture();
    const receiver = 'lpst-kuma-receiver-' + randomUUID();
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
        server,
      );
      const local = (path) =>
        docker(
          'exec',
          receiver,
          'node',
          '-e',
          `fetch('http://127.0.0.1:4000${path}').then(r=>r.text()).then(x=>process.stdout.write(x))`,
        );
      const definitions = JSON.parse(
        readFileSync(new URL('../monitors.json', import.meta.url), 'utf8'),
      );
      const configured = await reconcileKuma({
        url: f.url,
        definitions,
        manifestFile: join(f.root, 'managed.json'),
        credentials: {
          username: 'maxime',
          password: fixturePassword,
          productionIpv4: '203.0.113.10',
        },
      });
      session = await login(f);
      for (const d of definitions)
        if (d.type !== 'push')
          await ack(session.s, 'pauseMonitor', configured.monitorIds[d.key]);
      const notification = await ack(
        session.s,
        'addNotification',
        {
          name: 'Isolated recording receiver',
          type: 'webhook',
          isDefault: false,
          active: true,
          applyExisting: false,
          webhookURL: 'http://' + receiver + ':4000/notify',
          webhookContentType: 'json',
        },
        null,
      );
      assert.equal(notification.ok, true);
      const push = (
        await ack(session.s, 'getMonitor', configured.monitorIds['host-health'])
      ).monitor;
      await ack(session.s, 'editMonitor', {
        ...push,
        notificationIDList: { [notification.id]: true },
      });
      const pulse = async (status) => {
        const response = await fetch(
          f.url +
            '/api/push/' +
            push.pushToken +
            '?status=' +
            status +
            '&msg=fixture',
        );
        assert.equal((await response.json()).ok, true);
      };
      await pulse('up');
      await pulse('down');
      const events = () => JSON.parse(local('/events'));
      const received = (id, status) =>
        events().some(
          (e) => e.monitor?.id === id && e.heartbeat?.status === status,
        );
      await until(() => received(push.id, 0), 15);
      await pulse('up');
      await until(() => received(push.id, 1), 15);
      const lastPulse = Date.now();
      // HTTP retry transitions run while the real 180-second push deadline elapses.
      const added = await ack(session.s, 'add', {
        name: 'Isolated failure fixture',
        type: 'http',
        url: 'http://' + receiver + ':4000/health',
        interval: 20,
        retryInterval: 20,
        maxretries: 2,
        timeout: 5,
        accepted_statuscodes: ['200'],
        notificationIDList: { [notification.id]: true },
        conditions: [],
        kafkaProducerBrokers: [],
        kafkaProducerSaslOptions: {},
        rabbitmqNodes: [],
      });
      assert.equal(added.ok, true);
      await delay(1500);
      local('/down');
      await until(() => received(added.monitorID, 0), 90);
      local('/up');
      await until(() => received(added.monitorID, 1), 35);
      const initialDowns = events().filter(
        (e) => e.monitor?.id === push.id && e.heartbeat?.status === 0,
      ).length;
      await until(
        () =>
          events().filter(
            (e) => e.monitor?.id === push.id && e.heartbeat?.status === 0,
          ).length > initialDowns,
        210,
      );
      assert.ok(
        Date.now() - lastPulse >= 179000,
        'the production push definition must keep its three-minute deadline',
      );
      const count = events().filter(
        (e) => e.monitor?.id === push.id && e.heartbeat?.status === 1,
      ).length;
      await pulse('up');
      await until(
        () =>
          events().filter(
            (e) => e.monitor?.id === push.id && e.heartbeat?.status === 1,
          ).length > count,
        15,
      );
    } finally {
      session?.s.disconnect();
      docker('rm', '-f', receiver);
      await stopKumaFixture(f);
    }
  },
);
