// -----------------------------------------------------------------------------
// Entry point of the Gladys external integration: SDK wiring only. The cloud
// logic lives in src/devices/index.js (MachineService), the La Marzocco API in
// src/lamarzocco.js. Handlers are registered BEFORE connect().
//
// Environment variables provided by the Gladys supervisor (read by the SDK):
// GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN, GLADYS_INTEGRATION_SELECTOR.
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { normalizeConfig } from './src/config.js';
import { MachineService } from './src/devices/index.js';
import { SCENE_ACTIONS } from './src/scenes.js';
import { WIDGETS, refreshWidgets } from './src/widgets.js';

const gladys = new GladysIntegration();
const service = new MachineService(gladys);

// Current configuration (hot-reloaded via onConfigUpdated).
let config = normalizeConfig();

const NOT_CONFIGURED = {
  en: 'Fill in your La Marzocco account in the configuration.',
  fr: 'Renseignez votre compte La Marzocco dans la configuration.',
  de: 'Tragen Sie Ihr La-Marzocco-Konto in der Konfiguration ein.',
  es: 'Introduzca su cuenta de La Marzocco en la configuración.',
};

// Apply a configuration: log in, read the machines, publish them to Gladys and
// report the connection status shown in the Configuration screen.
async function applyConfig(raw) {
  config = normalizeConfig(raw);
  if (!(await service.configure(config))) {
    await gladys.setConnectionStatus(false, NOT_CONFIGURED);
    return;
  }
  try {
    await service.refreshMachines();
    await gladys.publishDiscoveredDevices(service.buildDevices());
    refreshWidgets(gladys);
    await gladys.setConnectionStatus(true);
  } catch (err) {
    // Never log the credentials: the error message holds none.
    logger.error(`La Marzocco connection failed: ${err.message}`);
    await gladys.setConnectionStatus(false, {
      en: `La Marzocco cloud: ${err.message}`,
      fr: `Cloud La Marzocco : ${err.message}`,
      de: `La-Marzocco-Cloud: ${err.message}`,
      es: `Nube de La Marzocco: ${err.message}`,
    });
  }
}

// --- Discovery: Gladys asks for the list of devices --------------------------
gladys.onScanRequest(async () => {
  logger.info('onScanRequest -> publishing the machines');
  if (service.configured) {
    await service.refreshMachines();
  }
  await gladys.publishDiscoveredDevices(service.buildDevices());
});

// --- Command: the user acts on a controllable feature ------------------------
gladys.onSetValue(async (device, feature, value) => {
  logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
  // A throw makes the SDK send a success:false acknowledgement.
  await service.setValue(device, feature, value);
  refreshWidgets(gladys);
});

// --- Polling: Gladys asks to refresh a device (once a minute at most) --------
gladys.onPoll(async (device) => {
  if (await service.pollDevice(device.external_id, config)) {
    refreshWidgets(gladys);
  }
});

// --- Manifest action: the "Test the connection" button -----------------------
gladys.onAction('test_connection', async () => {
  if (!(await service.configure(config))) {
    return NOT_CONFIGURED;
  }
  const machines = await service.refreshMachines();
  const names = machines.map((machine) => machine.name).join(', ') || '-';
  return {
    en: `Connected: ${machines.length} machine(s) found (${names}).`,
    fr: `Connecté : ${machines.length} machine(s) trouvée(s) (${names}).`,
    de: `Verbunden: ${machines.length} Maschine(n) gefunden (${names}).`,
    es: `Conectado: ${machines.length} máquina(s) encontrada(s) (${names}).`,
  };
});

// --- Scene actions and dashboard widgets --------------------------------------
for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
  gladys.onSceneAction(key, (fields) => handler(service, { fields }));
}
for (const [key, widget] of Object.entries(WIDGETS)) {
  gladys.onWidgetGet(key, (request) => widget.get(service, request));
  gladys.onWidgetAction(key, (actionKey, params, { settings }) =>
    widget.action(service, { actionKey, params, settings }),
  );
}

gladys.onConfigUpdated((newConfig) => applyConfig(newConfig));

// The SDK logs the WebSocket lifecycle itself.
gladys.on('connected', async () => {
  try {
    await applyConfig(await gladys.getConfig());
  } catch (err) {
    logger.error(`Post-connection initialization failed: ${err.message}`);
  }
});

gladys.handleShutdown((signal) => logger.info(`Received ${signal} -> graceful shutdown`));

logger.info('Starting the La Marzocco integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
