import assert from 'node:assert/strict';
import test from 'node:test';
import { clampPositionToDisplays, defaultSettings, parsePosition, parseSettings } from '../src/settings.ts';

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

test('saved pet positions clamp to a display work area, including negative display origins', () => {
  const displays = [
    { x: 0, y: 0, width: 1440, height: 900 },
    { x: -1920, y: -120, width: 1920, height: 1080 },
  ];
  assert.deepEqual(clampPositionToDisplays({ x: -1850, y: 850 }, { width: 280, height: 290 }, displays), { x: -1850, y: 670 });
  assert.deepEqual(clampPositionToDisplays({ x: 2000, y: 800 }, { width: 280, height: 290 }, displays), { x: 1160, y: 610 });
});

test('an offscreen position moves to its nearest display and no displays preserve it', () => {
  const displays = [{ x: 0, y: 0, width: 1000, height: 800 }];
  assert.deepEqual(clampPositionToDisplays({ x: 3000, y: -2000 }, { width: 280, height: 290 }, displays), { x: 720, y: 0 });
  assert.deepEqual(clampPositionToDisplays({ x: 3000, y: -2000 }, { width: 280, height: 290 }, []), { x: 3000, y: -2000 });
});
