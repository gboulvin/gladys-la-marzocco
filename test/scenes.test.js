import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { MachineService } from '../src/devices/index.js';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { normalizeConfig } from '../src/config.js';
import { SERIAL, fakeClient } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const keysOf = (list) => (list ?? []).map((entry) => entry.key);
const declared = (key) => manifest.scene_actions.find((a) => a.key === key);

async function setup() {
  const gladys = createFakeGladys();
  const client = fakeClient();
  const service = new MachineService(gladys, { createClient: async () => client });
  await service.configure(normalizeConfig({ username: 'a', password: 'b' }));
  await service.refreshMachines();
  return { gladys, client, service, device: gladys.externalIds('machine', SERIAL).device };
}

test('set_power turns the machine on or to standby and returns the declared output', async () => {
  const { client, service, device } = await setup();
  const outputs = await SCENE_ACTIONS.set_power(service, { fields: { device, state: 'standby' } });
  assert.deepEqual(outputs, { power: false });
  assert.deepEqual(client.calls, [['mode', SERIAL, 'StandBy']]);
  assert.deepEqual(await SCENE_ACTIONS.set_power(service, { fields: { device, state: 'on' } }), {
    power: true,
  });
  for (const key of Object.keys(outputs)) {
    assert.ok(keysOf(declared('set_power').outputs).includes(key));
  }
});

test('set_boiler_temperature sets the target and returns it', async () => {
  const { client, service, device } = await setup();
  const outputs = await SCENE_ACTIONS.set_boiler_temperature(service, {
    fields: { device, boiler: 'coffee', temperature: 96 },
  });
  assert.deepEqual(outputs, { temperature: 96 });
  assert.deepEqual(client.calls, [['temperature', SERIAL, 'coffee', 96]]);
  assert.ok(keysOf(declared('set_boiler_temperature').outputs).includes('temperature'));
});

test('a scene action on an unknown machine or an out-of-range value fails', async () => {
  const { service, device } = await setup();
  await assert.rejects(
    SCENE_ACTIONS.set_power(service, { fields: { device: 'nope', state: 'on' } }),
    /Unknown machine/,
  );
  await assert.rejects(
    SCENE_ACTIONS.set_boiler_temperature(service, {
      fields: { device, boiler: 'coffee', temperature: 200 },
    }),
    /accepts/,
  );
});
