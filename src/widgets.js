// -----------------------------------------------------------------------------
// Dashboard widget `machine_status` (manifest `widgets`): the state of one
// machine (the chosen one, else the first), with a power button.
//
// Live tiles follow the published states by themselves; the status rows are
// computed from the last snapshot and re-pulled on every poll (see
// refreshWidgets) or after a button tap.
// -----------------------------------------------------------------------------

import { WIDGET_COLORS, createLogger } from '@gladysassistant/integration-sdk';
import { FEATURE, deviceExternalId, featureExternalId } from './devices/machine.js';

const logger = createLogger({ name: 'widgets' });

export const MACHINE_STATUS_WIDGET = 'machine_status';
const ACTIONS = { TOGGLE_POWER: 'toggle_power' };

const text = (en, fr, de, es) => ({ en, fr, de, es });

const POWER_ON = { value: text('On', 'Allumée', 'Ein', 'Encendida'), color: WIDGET_COLORS.SUCCESS };
const POWER_STANDBY = {
  value: text('Standby', 'En veille', 'Standby', 'En espera'),
  color: WIDGET_COLORS.NEUTRAL,
};
const OFFLINE = {
  value: text('Offline', 'Hors ligne', 'Offline', 'Sin conexión'),
  color: WIDGET_COLORS.DANGER,
};

function boilerStatus(coffee) {
  if (!coffee) {
    return null;
  }
  if (coffee.status === 'Ready') {
    return { value: text('Ready', 'Prête', 'Bereit', 'Lista'), color: WIDGET_COLORS.SUCCESS };
  }
  if (coffee.status === 'HeatingUp') {
    return {
      value: text('Heating up', 'Chauffe', 'Heizt auf', 'Calentando'),
      color: WIDGET_COLORS.WARNING,
    };
  }
  return null;
}

function pickMachine(service, settings) {
  return (
    (settings?.device && service.machineOf(settings.device)) ?? [...service.machines.values()][0]
  );
}

export const WIDGETS = {
  [MACHINE_STATUS_WIDGET]: {
    async get(service, { settings }) {
      logger.debug(`onWidgetGet <- ${MACHINE_STATUS_WIDGET}`);
      const machine = pickMachine(service, settings);
      if (!machine) {
        return {
          ttl_seconds: 60,
          components: [
            {
              type: 'text',
              text: text(
                'No machine yet: fill in your La Marzocco account in the integration settings.',
                "Aucune machine : renseignez votre compte La Marzocco dans la configuration de l'intégration.",
                'Noch keine Maschine: Tragen Sie Ihr La-Marzocco-Konto in der Konfiguration der Integration ein.',
                'Aún no hay máquina: introduzca su cuenta de La Marzocco en la configuración de la integración.',
              ),
            },
          ],
        };
      }
      const { gladys } = service;
      const { serialNumber: serial, snapshot } = machine;
      const live = (feature, label, icon) => ({
        type: 'value',
        label,
        icon,
        device_feature: featureExternalId(gladys, serial, feature),
      });
      const items = [
        {
          label: text('Machine', 'Machine', 'Maschine', 'Máquina'),
          icon: 'coffee',
          ...(!snapshot || !snapshot.connected ? OFFLINE : snapshot.on ? POWER_ON : POWER_STANDBY),
        },
      ];
      const heating = snapshot?.on ? boilerStatus(snapshot.coffee) : null;
      if (heating) {
        items.push({
          label: text('Coffee boiler', 'Chaudière café', 'Kaffeeboiler', 'Caldera de café'),
          icon: 'thermometer',
          ...heating,
        });
      }
      const components = [
        { type: 'text', text: machine.name, variant: 'heading' },
        live(
          FEATURE.COFFEE_TARGET,
          text('Coffee boiler', 'Chaudière café', 'Kaffeeboiler', 'Caldera café'),
          'thermometer',
        ),
      ];
      if (snapshot?.steam) {
        components.push(
          live(
            FEATURE.STEAM_TARGET,
            text('Steam boiler', 'Chaudière vapeur', 'Dampfboiler', 'Caldera vapor'),
            'wind',
          ),
        );
      }
      components.push(
        live(FEATURE.READY_IN, text('Ready in', 'Prête dans', 'Bereit in', 'Lista en'), 'clock'),
        { type: 'status', items },
        {
          type: 'button',
          label: text('On / Standby', 'Marche / Veille', 'Ein / Standby', 'Encender / Espera'),
          icon: 'power',
          style: 'secondary',
          action: {
            key: ACTIONS.TOGGLE_POWER,
            params: { device: deviceExternalId(gladys, serial) },
          },
        },
      );
      return { ttl_seconds: 300, components };
    },

    // Toggle from a fresh read: the content on screen may be a few minutes old.
    async action(service, { actionKey, params }) {
      logger.info(`onWidgetAction <- ${MACHINE_STATUS_WIDGET}.${actionKey}`);
      if (actionKey !== ACTIONS.TOGGLE_POWER) {
        throw new Error(`Unknown widget action: ${actionKey}`);
      }
      const serial = service.serialOf(params.device);
      if (!serial) {
        throw new Error('Unknown machine');
      }
      const { on } = await service.poll(serial);
      const now = await service.setPower(serial, !on);
      return now
        ? text(
            'Machine turned on.',
            'Machine allumée.',
            'Maschine eingeschaltet.',
            'Máquina encendida.',
          )
        : text(
            'Machine in standby.',
            'Machine en veille.',
            'Maschine im Standby.',
            'Máquina en espera.',
          );
    },
  },
};

/**
 * Freshness nudge: ask the core to re-pull every widget now instead of waiting
 * for the content TTL (after a poll, a config change or a reconnection).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
