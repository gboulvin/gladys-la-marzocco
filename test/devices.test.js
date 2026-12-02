import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEVICE_POLL_FREQUENCIES } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { MachineService } from '../src/devices/index.js';
import { FEATURE, featureExternalId } from '../src/devices/machine.js';
import { normalizeConfig } from '../src/config.js';
import { SERIAL, dashboard, fakeClient } from './helpers.js';

const config = normalizeConfig({ username: 'a@b.c', password: 'pw' });

async function setup(clientOptions, now = () => Date.parse('2026-01-01T00:00:00Z')) {
  const gladys = createFakeGladys();
  const client = fakeClient(clientOptions);
  const service = new MachineService(gladys, { createClient: async () => client, now });
  await service.configure(config);
  await service.refreshMachines();
  return { gladys, client, service };
}

test('without credentials the service is not configured', async () => {
  const service = new MachineService(createFakeGladys(), {
    createClient: async () => fakeClient(),
  });
  assert.equal(await service.configure(normalizeConfig()), false);
  assert.equal(service.configured, false);
  await assert.rejects(service.refreshMachines(), /Not configured/);
});

test('Gladys accepts the discovery payload, with every column it needs', async () => {
  const { gladys, service } = await setup();
  const devices = service.buildDevices();
  await gladys.publishDiscoveredDevices(devices);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
  const [device] = devices;
  assert.equal(device.external_id, gladys.externalIds('machine', SERIAL).device);
  assert.equal(device.poll_frequency, DEVICE_POLL_FREQUENCIES.EVERY_MINUTES);
  assert.equal(device.should_poll, true);
  assert.equal(device.features.length, 4);
  for (const feature of device.features) {
    assert.ok(feature.name, 'name');
    assert.ok(Number.isFinite(feature.min) && Number.isFinite(feature.max));
    assert.ok(feature.min <= feature.max);
    assert.equal(typeof feature.read_only, 'boolean');
    assert.equal(typeof feature.has_feedback, 'boolean');
  }
});

test('the steam boiler feature only exists on machines that have one', async () => {
  const { service } = await setup({ dashboards: [dashboard({ steam: false })] });
  assert.equal(service.buildDevices()[0].features.length, 3);
});

test('poll publishes the states', async () => {
  const { gladys, service } = await setup({ dashboards: [dashboard({ boiler: 'HeatingUp' })] });
  await service.poll(SERIAL);
  const published = Object.fromEntries(
    gladys.fake.states.map((s) => [s.device_feature_external_id ?? s.external_id, s.state]),
  );
  assert.equal(published[featureExternalId(gladys, SERIAL, FEATURE.POWER)], 1);
  assert.equal(published[featureExternalId(gladys, SERIAL, FEATURE.COFFEE_TARGET)], 94);
  assert.equal(published[featureExternalId(gladys, SERIAL, FEATURE.STEAM_TARGET)], 128);
  assert.equal(published[featureExternalId(gladys, SERIAL, FEATURE.READY_IN)], 8);
});

test('an offline machine publishes nothing', async () => {
  const { gladys, service } = await setup({ dashboards: [dashboard({ connected: false })] });
  await service.poll(SERIAL);
  assert.equal(gladys.fake.states.length, 0);
});

test('scene events fire on a power change and when the machine becomes ready, not on the first read', async () => {
  const { gladys, service } = await setup({
    dashboards: [
      dashboard({ mode: 'StandBy', status: 'StandBy', boiler: 'Off' }), // refreshMachines
      dashboard({ mode: 'StandBy', status: 'StandBy', boiler: 'Off' }),
      dashboard({ boiler: 'HeatingUp' }),
      dashboard({ boiler: 'Ready' }),
      dashboard({ boiler: 'Ready' }),
    ],
  });
  await service.poll(SERIAL);
  assert.equal(gladys.fake.sceneEvents.length, 0, 'no change yet');
  await service.poll(SERIAL);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => [e.key, e.data.state]),
    [['machine_power_changed', 'on']],
  );
  await service.poll(SERIAL);
  await service.poll(SERIAL);
  assert.deepEqual(
    gladys.fake.sceneEvents.map((e) => e.key),
    ['machine_power_changed', 'machine_ready'],
  );
  assert.equal(
    gladys.fake.sceneEvents[1].data.device,
    gladys.externalIds('machine', SERIAL).device,
  );
});

test('onSetValue routes the power and the temperatures to the cloud', async () => {
  const { gladys, client, service } = await setup();
  const device = { external_id: gladys.externalIds('machine', SERIAL).device };
  const feature = (key) => ({ external_id: featureExternalId(gladys, SERIAL, key) });
  await service.setValue(device, feature(FEATURE.POWER), 0);
  await service.setValue(device, feature(FEATURE.COFFEE_TARGET), 95);
  await service.setValue(device, feature(FEATURE.STEAM_TARGET), 129);
  assert.deepEqual(client.calls, [
    ['mode', SERIAL, 'StandBy'],
    ['temperature', SERIAL, 'coffee', 95],
    ['temperature', SERIAL, 'steam', 129],
  ]);
  assert.equal(gladys.fake.states.length, 3, 'the confirmed states are published');
  assert.equal(gladys.fake.sceneEvents.length, 0, 'a command never fires a scene event');
});

test('a temperature outside the range of the boiler is refused', async () => {
  const { client, service } = await setup();
  await assert.rejects(service.setTarget(SERIAL, 'coffee', 120), /85 to 104/);
  await assert.rejects(service.setTarget(SERIAL, 'coffee', 'hot'), /number/);
  assert.equal(client.calls.length, 0);
});

test('commands for an unknown device or feature fail', async () => {
  const { service } = await setup();
  await assert.rejects(
    service.setValue({ external_id: 'nope' }, { external_id: 'x' }, 1),
    /No machine/,
  );
  await assert.rejects(
    service.setValue(
      { external_id: service.buildDevices()[0].external_id },
      { external_id: 'x' },
      1,
    ),
    /No command/,
  );
});

test('the poller reads a machine at the refresh interval of the config', async () => {
  let now = Date.parse('2026-01-01T00:00:00Z');
  const { gladys, service } = await setup({}, () => now);
  const id = gladys.externalIds('machine', SERIAL).device;
  const everyFive = normalizeConfig({ username: 'a', password: 'b', poll_frequency: 300 });
  assert.equal(await service.pollDevice(id, everyFive), true);
  for (let minute = 1; minute < 5; minute += 1) {
    now += 60_000;
    assert.equal(await service.pollDevice(id, everyFive), false, `skipped at ${minute} min`);
  }
  now += 60_000 - 50;
  assert.equal(await service.pollDevice(id, everyFive), true);
  assert.equal(await service.pollDevice('unknown', everyFive), false);
});
