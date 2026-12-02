// -----------------------------------------------------------------------------
// The machine service: the one place that talks to the La Marzocco cloud on
// behalf of the devices, the scene actions and the widgets. It keeps the last
// snapshot of every machine (what the widget shows, what the scene triggers
// compare against) and publishes the states to Gladys.
// -----------------------------------------------------------------------------

import { DEVICE_POLL_FREQUENCIES, createLogger } from '@gladysassistant/integration-sdk';
import { hasCredentials } from '../config.js';
import {
  LaMarzoccoClient,
  MACHINE_MODES,
  minutesUntilReady,
  parseDashboard,
} from '../lamarzocco.js';
import { loadInstallation } from '../installation.js';
import {
  FEATURE,
  MACHINE_READY_TRIGGER,
  POWER_CHANGED_TRIGGER,
  buildDevice,
  deviceExternalId,
  featureExternalId,
} from './machine.js';

const logger = createLogger({ name: 'machines' });

// Gladys' poll ticks drift by a few milliseconds: a read due within the next
// half-minute runs now, so a 300 s interval does not slip to 360 s.
const POLL_TOLERANCE_MS = DEVICE_POLL_FREQUENCIES.EVERY_MINUTES / 2;

const BOILERS = { coffee: FEATURE.COFFEE_TARGET, steam: FEATURE.STEAM_TARGET };

export class MachineService {
  /**
   * @param {object} gladys the SDK instance
   * @param {{ createClient?: Function, now?: () => number }} [options]
   */
  constructor(gladys, { createClient, now = Date.now } = {}) {
    this.gladys = gladys;
    this.now = now;
    this.createClient =
      createClient ??
      (async (credentials) =>
        new LaMarzoccoClient(credentials, { installation: await loadInstallation() }));
    this.client = null;
    this.credentials = null;
    /** @type {Map<string, {serialNumber: string, name: string, modelName: string, snapshot: object|null}>} */
    this.machines = new Map();
    this.lastReads = new Map();
  }

  /** Apply a (new) configuration; resolves false while credentials are missing. */
  async configure(config) {
    if (!hasCredentials(config)) {
      this.client = null;
      this.credentials = null;
      this.machines.clear();
      return false;
    }
    const credentials = { username: config.username, password: config.password };
    if (
      !this.client ||
      this.credentials.username !== credentials.username ||
      this.credentials.password !== credentials.password
    ) {
      this.client = await this.createClient(credentials);
      this.credentials = credentials;
      this.machines.clear();
    }
    return true;
  }

  get configured() {
    return this.client !== null;
  }

  #requireClient() {
    if (!this.client) {
      throw new Error('Not configured: fill in the La Marzocco account in the configuration');
    }
    return this.client;
  }

  /** Read the machines of the account and their dashboard. */
  async refreshMachines() {
    const client = this.#requireClient();
    const found = await client.listMachines();
    const known = new Map();
    for (const machine of found) {
      const previous = this.machines.get(machine.serialNumber);
      let snapshot = previous?.snapshot ?? null;
      try {
        snapshot = parseDashboard(await client.getDashboard(machine.serialNumber));
      } catch (err) {
        logger.warn(`Dashboard of ${machine.serialNumber} unavailable: ${err.message}`);
      }
      known.set(machine.serialNumber, { ...machine, snapshot });
    }
    this.machines = known;
    return [...known.values()];
  }

  /** Discovery payloads of the known machines. */
  buildDevices() {
    return [...this.machines.values()].map((machine) => buildDevice(this.gladys, machine));
  }

  /** Serial of the machine owning a Gladys device external_id (or a user-chosen one). */
  serialOf(externalId) {
    return [...this.machines.keys()].find(
      (serial) => deviceExternalId(this.gladys, serial) === externalId,
    );
  }

  machineOf(externalId) {
    const serial = this.serialOf(externalId);
    return serial ? this.machines.get(serial) : undefined;
  }

  /**
   * Read a machine and publish its states. Fires the scene triggers whose
   * event happened since the previous read (never on the first one).
   */
  async poll(serial) {
    const machine = this.machines.get(serial);
    if (!machine) {
      throw new Error(`Unknown machine ${serial}`);
    }
    const snapshot = parseDashboard(await this.#requireClient().getDashboard(serial));
    const previous = machine.snapshot;
    machine.snapshot = snapshot;
    if (!snapshot.connected) {
      logger.warn(`Machine ${serial} is offline`);
      return snapshot;
    }
    const { gladys } = this;
    const publish = (feature, value) =>
      gladys.publishState(featureExternalId(gladys, serial, feature), value);
    await publish(FEATURE.POWER, snapshot.on ? 1 : 0);
    if (snapshot.coffee) {
      await publish(FEATURE.COFFEE_TARGET, snapshot.coffee.target);
      await publish(FEATURE.READY_IN, minutesUntilReady(snapshot.coffee, this.now()));
    }
    if (snapshot.steam) {
      await publish(FEATURE.STEAM_TARGET, snapshot.steam.target);
    }
    await this.#fireEvents(serial, previous, snapshot);
    return snapshot;
  }

  async #fireEvents(serial, previous, snapshot) {
    if (!previous || !previous.connected) {
      return;
    }
    const device = deviceExternalId(this.gladys, serial);
    if (previous.on !== snapshot.on) {
      await this.gladys.publishSceneEvent(POWER_CHANGED_TRIGGER, {
        device,
        state: snapshot.on ? 'on' : 'standby',
      });
    }
    if (previous.coffee?.status !== 'Ready' && snapshot.coffee?.status === 'Ready') {
      await this.gladys.publishSceneEvent(MACHINE_READY_TRIGGER, { device });
    }
  }

  /**
   * Poll dispatcher at the refresh interval of the config (`poll_frequency`,
   * seconds): Gladys polls every minute, slower intervals skip polls.
   * Resolves true when the machine was read. A failed read is retried next time.
   */
  async pollDevice(externalId, config) {
    const serial = this.serialOf(externalId);
    if (!serial) {
      return false;
    }
    const lastRead = this.lastReads.get(serial);
    const now = this.now();
    if (
      lastRead !== undefined &&
      now - lastRead < config.poll_frequency * 1000 - POLL_TOLERANCE_MS
    ) {
      return false;
    }
    await this.poll(serial);
    this.lastReads.set(serial, now);
    return true;
  }

  /** Turn a machine on (BrewingMode) or put it in standby. */
  async setPower(serial, on) {
    if (!this.machines.has(serial)) {
      throw new Error(`Unknown machine ${serial}`);
    }
    await this.#requireClient().setMode(serial, on ? MACHINE_MODES.ON : MACHINE_MODES.STANDBY);
    const machine = this.machines.get(serial);
    // Remember the state we just asked for: the next poll must not report it
    // as an event (a scene action never triggers a scene event itself).
    if (machine.snapshot) {
      machine.snapshot = { ...machine.snapshot, on };
    }
    await this.gladys.publishState(
      featureExternalId(this.gladys, serial, FEATURE.POWER),
      on ? 1 : 0,
    );
    return on;
  }

  /** Set the target temperature (°C) of the `coffee` or `steam` boiler. */
  async setTarget(serial, boiler, temperature) {
    const machine = this.machines.get(serial);
    if (!machine) {
      throw new Error(`Unknown machine ${serial}`);
    }
    const feature = BOILERS[boiler];
    const state = machine.snapshot?.[boiler];
    if (!feature || (boiler === 'steam' && !state)) {
      throw new Error(`This machine has no settable ${boiler} boiler temperature`);
    }
    const value = Number(temperature);
    if (!Number.isFinite(value)) {
      throw new Error('The temperature must be a number');
    }
    if ((state?.min != null && value < state.min) || (state?.max != null && value > state.max)) {
      throw new Error(`The ${boiler} boiler accepts ${state.min} to ${state.max} °C`);
    }
    await this.#requireClient().setBoilerTemperature(serial, boiler, value);
    if (state) {
      state.target = value;
    }
    await this.gladys.publishState(featureExternalId(this.gladys, serial, feature), value);
    return value;
  }

  /** Handler of `onSetValue`: route a Gladys command to the machine. */
  async setValue(device, feature, value) {
    const serial = this.serialOf(device.external_id);
    if (!serial) {
      throw new Error(`No machine for ${device.external_id}`);
    }
    if (feature.external_id === featureExternalId(this.gladys, serial, FEATURE.POWER)) {
      return this.setPower(serial, value === 1);
    }
    for (const [boiler, key] of Object.entries(BOILERS)) {
      if (feature.external_id === featureExternalId(this.gladys, serial, key)) {
        return this.setTarget(serial, boiler, value);
      }
    }
    throw new Error(`No command for ${feature.external_id}`);
  }
}
