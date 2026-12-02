import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, createVerify, createPublicKey } from 'node:crypto';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  LaMarzoccoClient,
  buildInstallation,
  generateRequestProof,
  minutesUntilReady,
  parseDashboard,
  signedHeaders,
} from '../src/lamarzocco.js';
import { loadInstallation } from '../src/installation.js';
import { dashboard } from './helpers.js';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
const installation = buildInstallation('inst-1', pem);

test('the request proof matches the reference algorithm', () => {
  // Value computed with a direct port of pylamarzocco's generate_request_proof.
  const secret = Buffer.from(Array.from({ length: 32 }, (_, i) => i)).toString('base64');
  assert.equal(
    generateRequestProof('inst-1.abc', secret),
    'I83JzDHP10RpVVKCLtA91Uvm3KfqG5crpEFBs7YnB7o=',
  );
});

test('a signed request carries a signature verifiable with the installation public key', () => {
  const headers = signedHeaders(installation, 1_700_000_000_000, 'nonce-1');
  assert.equal(headers['X-App-Installation-Id'], 'inst-1');
  const proof = generateRequestProof('inst-1.nonce-1.1700000000000', installation.secret);
  const ok = createVerify('SHA256')
    .update(`inst-1.nonce-1.1700000000000.${proof}`)
    .verify(createPublicKey(pem), Buffer.from(headers['X-Request-Signature'], 'base64'));
  assert.ok(ok);
});

function scriptedFetch(routes, log = []) {
  return async (url, init) => {
    const route = url.replace('https://lion.lamarzocco.io/api/customer-app', '');
    log.push({ route, method: init.method, headers: init.headers, body: init.body });
    const answer = routes[route];
    const { status = 200, body = {} } = typeof answer === 'function' ? answer() : answer;
    return { status, text: async () => JSON.stringify(body) };
  };
}

test('the client registers, signs in once, then lists machines and sends commands', async () => {
  const log = [];
  const fetchImpl = scriptedFetch(
    {
      '/auth/init': {},
      '/auth/signin': { body: { accessToken: 'tok', refreshToken: 'ref' } },
      '/things': { body: [{ serialNumber: 'S1', name: 'Micra', modelName: 'Linea Micra' }, {}] },
      '/things/S1/command/CoffeeMachineChangeMode': {},
      '/things/S1/command/CoffeeMachineSettingCoffeeBoilerTargetTemperature': {},
    },
    log,
  );
  const client = new LaMarzoccoClient(
    { username: 'a@b.c', password: 'pw' },
    { installation, fetchImpl },
  );
  assert.deepEqual(await client.listMachines(), [
    { serialNumber: 'S1', name: 'Micra', modelName: 'Linea Micra' },
  ]);
  await client.setMode('S1', 'StandBy');
  await client.setBoilerTemperature('S1', 'coffee', 93.04);
  assert.deepEqual(
    log.map((entry) => entry.route),
    [
      '/auth/init',
      '/auth/signin',
      '/things',
      '/things/S1/command/CoffeeMachineChangeMode',
      '/things/S1/command/CoffeeMachineSettingCoffeeBoilerTargetTemperature',
    ],
    'registered and signed in a single time',
  );
  assert.equal(log[2].headers.Authorization, 'Bearer tok');
  assert.deepEqual(JSON.parse(log[3].body), { mode: 'StandBy' });
  assert.deepEqual(JSON.parse(log[4].body), { boilerIndex: 1, targetTemperature: 93 });
});

test('the client refreshes a token about to expire', async () => {
  let now = 0;
  const log = [];
  const fetchImpl = scriptedFetch(
    {
      '/auth/init': {},
      '/auth/signin': { body: { accessToken: 'tok', refreshToken: 'ref' } },
      '/auth/refreshtoken': { body: { accessToken: 'tok2', refreshToken: 'ref2' } },
      '/things': { body: [] },
    },
    log,
  );
  const client = new LaMarzoccoClient(
    { username: 'a', password: 'b' },
    { installation, fetchImpl, now: () => now },
  );
  await client.listMachines();
  now = 55 * 60 * 1000;
  await client.listMachines();
  assert.ok(log.some((entry) => entry.route === '/auth/refreshtoken'));
  assert.equal(log.at(-1).headers.Authorization, 'Bearer tok2');
});

test('a wrong password is reported without echoing it', async () => {
  const fetchImpl = scriptedFetch({ '/auth/init': {}, '/auth/signin': { status: 401 } });
  const client = new LaMarzoccoClient(
    { username: 'a', password: 'secret-pw' },
    { installation, fetchImpl },
  );
  await assert.rejects(client.listMachines(), (err) => {
    assert.match(err.message, /Invalid e-mail or password/);
    assert.ok(!err.message.includes('secret-pw'));
    return true;
  });
});

test('a network failure becomes a readable error', async () => {
  const client = new LaMarzoccoClient(
    { username: 'a', password: 'b' },
    {
      installation,
      fetchImpl: async () => {
        throw new Error('offline');
      },
    },
  );
  await assert.rejects(client.listMachines(), /unreachable/);
});

test('parseDashboard reduces the widgets', () => {
  const on = parseDashboard(dashboard());
  assert.equal(on.on, true);
  assert.equal(on.coffee.target, 94);
  assert.equal(on.coffee.min, 85);
  assert.equal(on.steam.target, 128);
  const standby = parseDashboard(dashboard({ mode: 'StandBy', status: 'StandBy', steam: false }));
  assert.equal(standby.on, false);
  assert.equal(standby.steam, null);
  assert.equal(parseDashboard(dashboard({ status: 'Brewing' })).brewing, true);
  assert.equal(parseDashboard({}).coffee, null);
});

test('minutesUntilReady rounds up and never goes negative', () => {
  const boiler = parseDashboard(dashboard({ boiler: 'HeatingUp' })).coffee;
  const start = Date.parse('2026-01-01T00:00:00Z');
  assert.equal(minutesUntilReady(boiler, start), 8);
  assert.equal(minutesUntilReady(boiler, start + 3_600_000), 0);
  assert.equal(minutesUntilReady(null), 0);
});

test('the installation is created once and reused', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'marzocco-'));
  const first = await loadInstallation(dir);
  const second = await loadInstallation(dir);
  assert.deepEqual(second, first);
  const stored = JSON.parse(await readFile(path.join(dir, 'installation.json'), 'utf8'));
  assert.ok(!('password' in stored));
});
