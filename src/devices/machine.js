// -----------------------------------------------------------------------------
// Device type: coffee machine. One Gladys device per machine of the account,
// its `platformId` being the machine serial number (stable, never the name).
//
// Features:
//   - power        : switch, on (BrewingMode) / standby;
//   - coffee-target: target temperature of the coffee boiler;
//   - steam-target : target temperature of the steam boiler (machines that
//                    have a settable one only);
//   - ready-in     : minutes before the coffee boiler is ready (the timer).
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';

export const DEVICE_TYPE = 'machine';

export const FEATURE = {
  POWER: 'power',
  COFFEE_TARGET: 'coffee-target',
  STEAM_TARGET: 'steam-target',
  READY_IN: 'ready-in',
};

// Static bounds Gladys stores; the real range of a boiler is checked on command.
const TEMPERATURE_RANGE = { min: 80, max: 130 };
const READY_IN_MAX_MINUTES = 120;

// Scene trigger keys, as declared in the manifest `scene_triggers` field.
export const POWER_CHANGED_TRIGGER = 'machine_power_changed';
export const MACHINE_READY_TRIGGER = 'machine_ready';
export const SCENE_TRIGGER_KEYS = [POWER_CHANGED_TRIGGER, MACHINE_READY_TRIGGER];

export function deviceExternalId(gladys, serial) {
  return gladys.externalIds(DEVICE_TYPE, serial).device;
}

export function featureExternalId(gladys, serial, feature) {
  return gladys.externalIds(DEVICE_TYPE, serial).feature(feature);
}

function targetFeature(ids, key, name) {
  return {
    name,
    external_id: ids.feature(key),
    category: DEVICE_FEATURE_CATEGORIES.THERMOSTAT,
    type: DEVICE_FEATURE_TYPES.THERMOSTAT.TARGET_TEMPERATURE,
    unit: DEVICE_FEATURE_UNITS.CELSIUS,
    ...TEMPERATURE_RANGE,
    read_only: false,
    has_feedback: true,
    keep_history: true,
  };
}

/**
 * Discovery payload of a machine.
 * @param {{ serialNumber: string, name: string, snapshot: object }} machine
 */
export function buildDevice(gladys, machine) {
  const ids = gladys.externalIds(DEVICE_TYPE, machine.serialNumber);
  const features = [
    {
      name: 'Power',
      external_id: ids.feature(FEATURE.POWER),
      category: DEVICE_FEATURE_CATEGORIES.SWITCH,
      type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
      min: 0,
      max: 1,
      read_only: false,
      has_feedback: true,
      keep_history: true,
    },
    targetFeature(ids, FEATURE.COFFEE_TARGET, 'Coffee boiler target'),
  ];
  if (machine.snapshot?.steam) {
    features.push(targetFeature(ids, FEATURE.STEAM_TARGET, 'Steam boiler target'));
  }
  features.push({
    name: 'Ready in',
    external_id: ids.feature(FEATURE.READY_IN),
    category: DEVICE_FEATURE_CATEGORIES.DURATION,
    type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
    unit: DEVICE_FEATURE_UNITS.MINUTES,
    min: 0,
    max: READY_IN_MAX_MINUTES,
    read_only: true,
    has_feedback: false,
    keep_history: true,
  });
  return {
    name: machine.name,
    external_id: ids.device,
    // Gladys polls once a minute; the user's interval is applied by skipping.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features,
  };
}
