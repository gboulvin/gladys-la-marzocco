# La Marzocco

Steuern Sie Ihre La-Marzocco-Kaffeemaschinen über Gladys: Ein, Standby, Boilertemperatur und Aufheiz-Timer. Die Maschinen werden über die La-Marzocco-Cloud (die der App La Marzocco Home) erreicht und müssen daher online sein.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **La Marzocco** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Reiter **Konfiguration** und geben Sie E-Mail und Passwort Ihres La-Marzocco-Home-Kontos ein. Das Passwort wird nur an die La-Marzocco-Cloud gesendet und nie in die Logs geschrieben. **Verbindung testen** prüft das Konto. Das Aktualisierungsintervall (mindestens eine Minute) legt fest, wie oft die Maschinen gelesen werden.

## Verwendung

Jede Maschine des Kontos erscheint im Entdeckungs-Reiter von Gladys. Nach dem Hinzufügen stehen bereit:

- **Power**: Schalter Ein / Standby;
- **Coffee boiler target** (und **Steam boiler target** bei Maschinen, die das erlauben): Zieltemperatur in °C, im von der Maschine akzeptierten Bereich;
- **Ready in**: Minuten, bis der Kaffeeboiler bereit ist (der Timer).

### Szenen und Dashboards

- Auslöser: **Maschine ein oder im Standby** und **Maschine bereit** (der Kaffeeboiler hat seine Temperatur erreicht).
- Aktionen: **Maschine ein- oder ausschalten** und **Boilertemperatur einstellen**.
- Widget **Kaffeemaschine**: Zustand, Boilertemperaturen, Timer und eine Ein/Standby-Taste.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-la-marzocco/issues).
