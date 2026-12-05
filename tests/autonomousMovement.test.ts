import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseWalkTarget, getLocomotionMotion, getWalkStep, shouldJumpDuringTrip } from '../src/autonomousMovement.ts';

test('every trip starts walking and only runs after the lead-in when the destination is far', () => {
  assert.equal(getLocomotionMotion(900, 0, 500), 'walk');
  assert.equal(getLocomotionMotion(900, 1499, 500), 'walk');
  assert.equal(getLocomotionMotion(900, 1500, 500), 'run');
  assert.equal(getLocomotionMotion(500, 1800, 500), 'walk');
  assert.equal(getLocomotionMotion(200, 1800, 500), 'walk');
});

test('a jump is an occasional separate event rather than a locomotion choice', () => {
  assert.equal(shouldJumpDuringTrip(0.079), true);
  assert.equal(shouldJumpDuringTrip(0.081), false);
  assert.equal(shouldJumpDuringTrip(-1), true);
  assert.equal(shouldJumpDuringTrip(1), false);
});

test('walk targets stay within the display bounds, including negative origins', () => {
  assert.equal(chooseWalkTarget(-1920, -280, () => 0), -1920);
  assert.equal(chooseWalkTarget(-1920, -280, () => 0.5), -1100);
  assert.equal(chooseWalkTarget(-1920, -280, () => 1), -280);
});

test('walk step advances toward the target at the configured speed', () => {
  assert.deepEqual(getWalkStep(100, 400, 0, 900, 1, 0.5), { x: 136, remaining: 264 });
  assert.deepEqual(getWalkStep(400, 100, 0, 900, 1, 0.5), { x: 364, remaining: -264 });
});

test('walk step stops at the target and never crosses display edges', () => {
  assert.deepEqual(getWalkStep(890, 950, 0, 900, 1, 1), { x: 900, remaining: 0 });
  assert.deepEqual(getWalkStep(-10, -100, -100, 900, 1, 1), { x: -82, remaining: -18 });
  assert.deepEqual(getWalkStep(20, 50, 0, 100, 1, 0), { x: 20, remaining: 30 });
});
