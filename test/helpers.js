// Shared fixtures: a fake La Marzocco client and dashboards. No network.

export const SERIAL = 'MR123456';

export function dashboard({
  mode = 'BrewingMode',
  status = 'PoweredOn',
  boiler = 'Ready',
  steam = true,
  connected = true,
} = {}) {
  const widgets = [
    { code: 'CMMachineStatus', index: 1, output: { status, mode } },
    {
      code: 'CMCoffeeBoiler',
      index: 1,
      output: {
        status: boiler,
        enabled: true,
        targetTemperature: 94,
        targetTemperatureMin: 85,
        targetTemperatureMax: 104,
        readyStartTime: boiler === 'Ready' ? null : '2026-01-01T00:07:30.000Z',
      },
    },
  ];
  if (steam) {
    widgets.push({
      code: 'CMSteamBoilerTemperature',
      index: 1,
      output: {
        status: 'Ready',
        enabled: true,
        targetTemperature: 128,
        targetTemperatureMin: 126,
        targetTemperatureMax: 131,
        targetTemperatureSupported: true,
      },
    });
  }
  return { connected, widgets };
}

/** A client double: `dashboards` is consumed one per read (the last one repeats). */
export function fakeClient({ dashboards = [dashboard()] } = {}) {
  const calls = [];
  let reads = 0;
  return {
    calls,
    async listMachines() {
      return [{ serialNumber: SERIAL, name: 'Linea Micra', modelName: 'Linea Micra' }];
    },
    async getDashboard() {
      return dashboards[Math.min(reads++, dashboards.length - 1)];
    },
    async setMode(serial, mode) {
      calls.push(['mode', serial, mode]);
    },
    async setBoilerTemperature(serial, boiler, temperature) {
      calls.push(['temperature', serial, boiler, temperature]);
    },
  };
}
