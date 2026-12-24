# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.1.0] - 2026-12-02

### Added

- La Marzocco cloud connection (account e-mail and password) with a "Test the connection" button.
- One device per machine: power switch (on / standby), coffee and steam boiler target temperatures, and a "ready in" timer in minutes.
- Scene triggers "Machine turned on or in standby" and "Machine ready", scene actions "Turn a machine on or to standby" and "Set a boiler temperature".
- "Coffee machine" dashboard widget with live temperatures, state and a power button.
- English, French, German and Spanish texts in the manifest and the documentation, and a cover image.

### Changed

- The SDK stays at `@gladysassistant/integration-sdk` 0.16.1, the latest release at the time of writing.
- The template's demo devices, weather provider, local transport and `GLADYS_PREFER_LOCAL` handling are removed: the integration is cloud only.

[Unreleased]: https://github.com/gboulvin/gladys-la-marzocco/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-la-marzocco/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-la-marzocco/releases/tag/v1.1.0
