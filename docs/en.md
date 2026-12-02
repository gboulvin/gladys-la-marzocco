# La Marzocco

Control your La Marzocco coffee machines from Gladys: turn on, standby, boiler temperature and ready timer. The machines are reached through the La Marzocco cloud (the one of the La Marzocco Home app), so they must be online.

## Installation

1. In Gladys, open **Integrations**, then the external integrations store.
2. Search for **La Marzocco** and click **Install**.
3. Wait for the container to start: the integration shows up in the list.

## Configuration

Open the **Configuration** tab and enter the e-mail and password of your La Marzocco Home account. The password is only sent to the La Marzocco cloud and is never written to the logs. Use **Test the connection** to check the account. The refresh interval (one minute minimum) sets how often the machines are read.

## Usage

Each machine of the account appears in the Gladys discovery tab. Add it to get:

- **Power**: on / standby switch;
- **Coffee boiler target** (and **Steam boiler target** on machines that allow it): target temperature in °C, within the range the machine accepts;
- **Ready in**: minutes before the coffee boiler is ready (the timer).

### Scenes and dashboards

- Triggers: **Machine turned on or in standby** and **Machine ready** (the coffee boiler reached its temperature).
- Actions: **Turn a machine on or to standby** and **Set a boiler temperature**.
- Widget **Coffee machine**: state, boiler temperatures, ready timer and an on/standby button.

## Help

A question or a problem? Ask on the [Gladys community forum](https://community.gladysassistant.com) or open an issue on the [GitHub repository](https://github.com/gboulvin/gladys-la-marzocco/issues).
