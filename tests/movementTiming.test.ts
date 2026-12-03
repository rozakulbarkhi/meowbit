import assert from 'node:assert/strict';
import test from 'node:test';
import { getMovementPollDelay } from '../src/movementTiming.ts';

test('autonomous movement polls every 50 ms while walking', () => {
  assert.equal(getMovementPollDelay(false, 'moving', 0, 10_000), 50);
});

test('resting movement waits for the phase deadline without polling', () => {
  assert.equal(getMovementPollDelay(false, 'resting', 8_000, 2_000), 6_000);
});

test('resting movement schedules a short tick once its deadline has passed', () => {
  assert.equal(getMovementPollDelay(false, 'resting', 8_000, 8_100), 50);
});

test('blocked movement backs off its timer', () => {
  assert.equal(getMovementPollDelay(true, 'moving', 8_000, 2_000), 250);
  assert.equal(getMovementPollDelay(true, 'resting', 8_000, 2_000), 250);
});
