import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultSettings, parsePosition, parseSettings } from '../src/settings.ts';

test('settings persistence restores valid saved preferences', () => {
  assert.deepEqual(parseSettings(JSON.stringify({
    size: 1.25,
    speed: 1.5,
    alwaysOnTop: false,
    behavior: 5,
    sleepAfter: 0,
    login: true,
  })), {
    size: 1.25,
    speed: 1.5,
    alwaysOnTop: false,
    behavior: 5,
    sleepAfter: 0,
    login: true,
  });
});

test('settings persistence falls back to defaults for malformed or out-of-range values', () => {
  assert.deepEqual(parseSettings('{not valid json'), defaultSettings);
  assert.deepEqual(parseSettings(JSON.stringify({ size: 2, speed: 0, behavior: 6, sleepAfter: -1, login: 'yes' })), defaultSettings);
  assert.deepEqual(parseSettings(null), defaultSettings);
});

test('position persistence accepts finite coordinates and rejects invalid data', () => {
  assert.deepEqual(parsePosition('{"x":-240,"y":980}'), { x: -240, y: 980 });
  assert.equal(parsePosition('{"x":1e400,"y":0}'), null);
  assert.equal(parsePosition('{"x":"10","y":20}'), null);
  assert.equal(parsePosition('not json'), null);
  assert.equal(parsePosition(null), null);
});
