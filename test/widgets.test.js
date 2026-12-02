import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { MachineService } from '../src/devices/index.js';
import { MACHINE_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { normalizeConfig } from '../src/config.js';
import { SERIAL, dashboard, fakeClient } from './helpers.js';

const widget = WIDGETS[MACHINE_STATUS_WIDGET];

async function setup(clientOptions) {
  const gladys = createFakeGladys();
  const client = fakeClient(clientOptions);
  const service = new MachineService(gladys, { createClient: async () => client });
  await service.configure(normalizeConfig({ username: 'a', password: 'b' }));
  await service.refreshMachines();
  return { gladys, client, service };
}

const get = (service, settings = {}) =>
  widget.get(service, { settings, language: 'en', units: 'metric' });

test('the content is rendered exactly as sent', async () => {
  const { service } = await setup();
  assert.deepEqual(validateWidgetContent(await get(service)), []);
  const { service: standby } = await setup({
    dashboards: [dashboard({ mode: 'StandBy', status: 'StandBy', steam: false, connected: false })],
  });
  assert.deepEqual(validateWidgetContent(await get(standby)), []);
});

test('without a machine the widget explains what to do', async () => {
  const service = new MachineService(createFakeGladys(), {
    createClient: async () => fakeClient(),
  });
  const content = await get(service);
  assert.deepEqual(validateWidgetContent(content), []);
  assert.ok(content.components[0].text.fr);
});

test('the live tiles reference features the integration publishes', async () => {
  const { gladys, service } = await setup();
  await gladys.publishDiscoveredDevices(service.buildDevices());
  const featureIds = new Set(
    service.buildDevices().flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = (await get(service)).components.filter((c) => c.device_feature);
  assert.ok(tiles.length >= 3);
  for (const tile of tiles) {
    assert.ok(featureIds.has(tile.device_feature), `unknown feature ${tile.device_feature}`);
  }
});

test('the power button toggles from a fresh read and answers a short toast', async () => {
  const { client, service } = await setup();
  const [button] = (await get(service)).components.filter((c) => c.type === 'button');
  const toast = await widget.action(service, {
    actionKey: button.action.key,
    params: button.action.params,
    settings: {},
  });
  assert.deepEqual(client.calls, [['mode', SERIAL, 'StandBy']], 'the machine was on');
  assert.ok(toast.en && toast.en.length <= 200);
});

test('an unknown widget action or machine fails, so the user sees the error', async () => {
  const { service } = await setup();
  await assert.rejects(
    widget.action(service, { actionKey: 'x', params: {} }),
    /Unknown widget action/,
  );
  await assert.rejects(
    widget.action(service, { actionKey: 'toggle_power', params: { device: 'nope' } }),
    /Unknown machine/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const gladys = createFakeGladys();
  refreshWidgets(gladys);
  assert.deepEqual(gladys.fake.widgetRefreshes, Object.keys(WIDGETS));
});
