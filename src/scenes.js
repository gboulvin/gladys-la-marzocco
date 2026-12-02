// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`), keyed by the same `key`; index.js
// registers each with `gladys.onSceneAction`. Fields arrive resolved; the
// returned object holds the declared `outputs`. A throw fails this action only.
// Scene TRIGGERS are fired by the service when a poll sees the event
// (src/devices/index.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

function requireSerial(service, externalId) {
  const serial = service.serialOf(externalId);
  if (!serial) {
    throw new Error(`Unknown machine ${externalId}`);
  }
  return serial;
}

export const SCENE_ACTIONS = {
  async set_power(service, { fields }) {
    logger.info(`Scene action set_power <- ${fields.device} ${fields.state}`);
    const serial = requireSerial(service, fields.device);
    const on = await service.setPower(serial, fields.state === 'on');
    return { power: on };
  },

  async set_boiler_temperature(service, { fields }) {
    logger.info(`Scene action set_boiler_temperature <- ${fields.device} ${fields.boiler}`);
    const serial = requireSerial(service, fields.device);
    const temperature = await service.setTarget(
      serial,
      fields.boiler ?? 'coffee',
      fields.temperature,
    );
    return { temperature };
  },
};
