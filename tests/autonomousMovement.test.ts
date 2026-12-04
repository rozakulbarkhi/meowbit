import assert from 'node:assert/strict';
import test from 'node:test';
import { chooseWalkTarget, getRandomMovementMotion, getWalkStep } from '../src/autonomousMovement.ts';

test('movement poses are selected across walk, run, and jump', () => {
  assert.equal(getRandomMovementMotion(0), 'walk');
  assert.equal(getRandomMovementMotion(0.34), 'run');
  assert.equal(getRandomMovementMotion(0.67), 'jump');
  assert.equal(getRandomMovementMotion(-1), 'walk');
  assert.equal(getRandomMovementMotion(1), 'jump');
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
