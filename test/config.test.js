import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, hasCredentials, normalizeConfig } from '../src/config.js';

test('normalizeConfig returns the defaults with empty credentials', () => {
  assert.deepEqual(normalizeConfig(), { username: '', password: '', ...DEFAULT_CONFIG });
  assert.equal(hasCredentials(normalizeConfig()), false);
});

test('normalizeConfig trims the e-mail and coerces numbers from a form', () => {
  const config = normalizeConfig({ username: ' a@b.c ', password: 'pw', poll_frequency: '300' });
  assert.equal(config.username, 'a@b.c');
  assert.equal(config.poll_frequency, 300);
  assert.equal(hasCredentials(config), true);
});

test('a garbage refresh interval falls back to the default', () => {
  assert.equal(
    normalizeConfig({ poll_frequency: 'abc' }).poll_frequency,
    DEFAULT_CONFIG.poll_frequency,
  );
});
