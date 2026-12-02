// -----------------------------------------------------------------------------
// La Marzocco cloud client ("customer app" API of lion.lamarzocco.io), the same
// one the official mobile app and Home Assistant's `pylamarzocco` use.
//
// Authentication, as the app does it:
//   1. once: an installation is registered (`/auth/init`) with a fresh ECDSA
//      P-256 key pair and a proof derived from a random installation id;
//   2. every request carries a signature (installation id, nonce, timestamp,
//      proof) made with that private key;
//   3. `/auth/signin` swaps the account e-mail and password for a bearer token,
//      refreshed with `/auth/refreshtoken`.
// The installation (id + keys) is stored under /data by src/installation.js:
// the password itself is never written anywhere.
//
// `fetch` is injected, so the tests never touch the network.
// -----------------------------------------------------------------------------

import { createHash, createPrivateKey, createPublicKey, createSign, randomUUID } from 'node:crypto';

export const BASE_URL = 'https://lion.lamarzocco.io/api/customer-app';

// Machine modes accepted by the `CoffeeMachineChangeMode` command.
export const MACHINE_MODES = { ON: 'BrewingMode', STANDBY: 'StandBy', ECO: 'EcoMode' };

// Widget codes of the dashboard we read.
const WIDGET = {
  STATUS: 'CMMachineStatus',
  COFFEE_BOILER: 'CMCoffeeBoiler',
  STEAM_BOILER_TEMPERATURE: 'CMSteamBoilerTemperature',
};

// Refresh the token this long before it expires (it lives one hour).
const TOKEN_LIFETIME_MS = 60 * 60 * 1000;
const TOKEN_REFRESH_MARGIN_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

export class LaMarzoccoError extends Error {
  constructor(message, { status, code } = {}) {
    super(message);
    this.name = 'LaMarzoccoError';
    this.status = status;
    this.code = code;
  }
}

const b64 = (buffer) => Buffer.from(buffer).toString('base64');
const sha256 = (data) => createHash('sha256').update(data).digest();

function publicKeyDer(privateKeyPem) {
  return createPublicKey(createPrivateKey(privateKeyPem)).export({ type: 'spki', format: 'der' });
}

/**
 * Create the key material of a new installation.
 * @param {string} installationId a random UUID
 * @param {string} privateKeyPem PKCS8 PEM of the P-256 key pair
 */
export function buildInstallation(installationId, privateKeyPem) {
  const publicDer = publicKeyDer(privateKeyPem);
  const secret = sha256(`${installationId}.${b64(publicDer)}.${b64(sha256(installationId))}`);
  return { installationId, privateKeyPem, secret: b64(secret) };
}

/** Proof of the La Marzocco app: a keyed scramble of `baseString`, hashed. */
export function generateRequestProof(baseString, secretB64) {
  const work = Buffer.from(secretB64, 'base64');
  if (work.length !== 32) {
    throw new Error('The installation secret must be 32 bytes');
  }
  for (const byte of Buffer.from(baseString, 'utf8')) {
    const index = byte % 32;
    const shift = work[(index + 1) % 32] & 7;
    const xored = byte ^ work[index];
    work[index] = ((xored << shift) | (xored >> (8 - shift))) & 0xff;
  }
  return b64(sha256(work));
}

/** Headers signing a request (after the installation was registered). */
export function signedHeaders(installation, now = Date.now(), nonce = randomUUID()) {
  const timestamp = String(now);
  const proofInput = `${installation.installationId}.${nonce}.${timestamp}`;
  const proof = generateRequestProof(proofInput, installation.secret);
  const signature = createSign('SHA256')
    .update(`${proofInput}.${proof}`)
    .sign(createPrivateKey(installation.privateKeyPem));
  return {
    'X-App-Installation-Id': installation.installationId,
    'X-Timestamp': timestamp,
    'X-Nonce': nonce,
    'X-Request-Signature': b64(signature),
  };
}

export class LaMarzoccoClient {
  /**
   * @param {{ username: string, password: string }} credentials
   * @param {{ installation: object, fetchImpl?: typeof fetch, now?: () => number }} options
   */
  constructor({ username, password }, { installation, fetchImpl = fetch, now = Date.now } = {}) {
    this.username = username;
    this.password = password;
    this.installation = installation;
    this.fetch = fetchImpl;
    this.now = now;
    this.token = null;
    this.registered = false;
  }

  async #request(method, path, { headers = {}, body } = {}) {
    let response;
    try {
      response = await this.fetch(`${BASE_URL}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (err) {
      throw new LaMarzoccoError(`La Marzocco cloud unreachable: ${err.message}`);
    }
    const text = await response.text();
    let data;
    try {
      data = text.trim() ? JSON.parse(text) : {};
    } catch {
      data = {};
    }
    if (response.status >= 200 && response.status < 300) {
      return data;
    }
    if (response.status === 401) {
      throw new LaMarzoccoError('Invalid e-mail or password', { status: 401 });
    }
    if (response.status === 403 && data.code === 'USER_MUST_ACCEPT_POLICY') {
      throw new LaMarzoccoError('The privacy policy must be accepted in the La Marzocco app', {
        status: 403,
        code: data.code,
      });
    }
    throw new LaMarzoccoError(`La Marzocco cloud answered HTTP ${response.status}`, {
      status: response.status,
    });
  }

  // The installation is registered once per key pair; registering again is harmless.
  async #register() {
    if (this.registered) {
      return;
    }
    const { installationId, privateKeyPem, secret } = this.installation;
    const publicDer = publicKeyDer(privateKeyPem);
    const baseString = `${installationId}.${b64(sha256(publicDer))}`;
    await this.#request('POST', '/auth/init', {
      headers: {
        'X-App-Installation-Id': installationId,
        'X-Request-Proof': generateRequestProof(baseString, secret),
      },
      body: { pk: b64(publicDer) },
    });
    this.registered = true;
  }

  async #storeToken(path, body) {
    const data = await this.#request('POST', path, {
      headers: signedHeaders(this.installation, this.now()),
      body,
    });
    this.token = {
      access: data.accessToken,
      refresh: data.refreshToken,
      expiresAt: this.now() + TOKEN_LIFETIME_MS,
    };
  }

  async #accessToken() {
    const now = this.now();
    if (this.token && this.token.expiresAt - TOKEN_REFRESH_MARGIN_MS > now) {
      return this.token.access;
    }
    if (this.token && this.token.expiresAt > now) {
      try {
        await this.#storeToken('/auth/refreshtoken', {
          username: this.username,
          refreshToken: this.token.refresh,
        });
        return this.token.access;
      } catch {
        // Fall through to a full sign-in.
      }
    }
    await this.#register();
    await this.#storeToken('/auth/signin', { username: this.username, password: this.password });
    return this.token.access;
  }

  async #call(method, path, body) {
    const access = await this.#accessToken();
    return this.#request(method, path, {
      headers: {
        ...signedHeaders(this.installation, this.now()),
        Authorization: `Bearer ${access}`,
      },
      body,
    });
  }

  /** Machines of the account: `[{ serialNumber, name, modelName }]`. */
  async listMachines() {
    const things = await this.#call('GET', '/things');
    return (Array.isArray(things) ? things : [])
      .filter((thing) => thing.serialNumber)
      .map((thing) => ({
        serialNumber: thing.serialNumber,
        name: thing.name || thing.modelName || thing.serialNumber,
        modelName: thing.modelName ?? '',
      }));
  }

  /** Raw dashboard of a machine, reduced by `parseDashboard`. */
  getDashboard(serial) {
    return this.#call('GET', `/things/${encodeURIComponent(serial)}/dashboard`);
  }

  #command(serial, command, body) {
    return this.#call('POST', `/things/${encodeURIComponent(serial)}/command/${command}`, body);
  }

  setMode(serial, mode) {
    return this.#command(serial, 'CoffeeMachineChangeMode', { mode });
  }

  setBoilerTemperature(serial, boiler, temperature) {
    const command =
      boiler === 'steam'
        ? 'CoffeeMachineSettingSteamBoilerTargetTemperature'
        : 'CoffeeMachineSettingCoffeeBoilerTargetTemperature';
    return this.#command(serial, command, {
      boilerIndex: 1,
      targetTemperature: Math.round(temperature * 10) / 10,
    });
  }
}

function boilerOf(output) {
  if (!output || !Number.isFinite(Number(output.targetTemperature))) {
    return null;
  }
  const readyAt = output.readyStartTime ? Date.parse(output.readyStartTime) : NaN;
  return {
    status: String(output.status ?? ''),
    enabled: output.enabled !== false,
    target: Number(output.targetTemperature),
    min: Number.isFinite(Number(output.targetTemperatureMin))
      ? Number(output.targetTemperatureMin)
      : null,
    max: Number.isFinite(Number(output.targetTemperatureMax))
      ? Number(output.targetTemperatureMax)
      : null,
    readyAt: Number.isFinite(readyAt) ? readyAt : null,
  };
}

/**
 * Reduce a dashboard to what the integration uses.
 * `on` is false in standby (and when the machine is offline).
 */
export function parseDashboard(dashboard) {
  const byCode = Object.fromEntries(
    (dashboard?.widgets ?? []).filter((w) => w?.code).map((w) => [w.code, w.output ?? {}]),
  );
  const status = byCode[WIDGET.STATUS] ?? {};
  const mode = String(status.mode ?? '');
  const machineStatus = String(status.status ?? '');
  const steam = byCode[WIDGET.STEAM_BOILER_TEMPERATURE];
  return {
    connected: dashboard?.connected !== false,
    mode,
    status: machineStatus,
    on: mode !== '' ? mode !== MACHINE_MODES.STANDBY : machineStatus !== 'StandBy',
    brewing: machineStatus === 'Brewing',
    coffee: boilerOf(byCode[WIDGET.COFFEE_BOILER]),
    // A steam boiler without a settable temperature only has levels: skip it.
    steam: steam && steam.targetTemperatureSupported !== false ? boilerOf(steam) : null,
  };
}

/** Minutes before a boiler is ready (0 when ready or not heating). */
export function minutesUntilReady(boiler, now = Date.now()) {
  if (!boiler || boiler.readyAt === null) {
    return 0;
  }
  return Math.max(0, Math.ceil((boiler.readyAt - now) / 60_000));
}
