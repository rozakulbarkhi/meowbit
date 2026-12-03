import assert from 'node:assert/strict';
import test from 'node:test';
import { animations, MOTIONS } from '../src/animations.ts';
import { getMotionDuration, getRandomIdleMotion, getRandomPlayableMotion, shouldPlayRandomIdle } from '../src/animationLogic.ts';

test('animation metadata covers every motion with valid playback values', () => {
  assert.deepEqual(Object.keys(animations).sort(), [...MOTIONS].sort());
  for (const animation of Object.values(animations)) {
    assert.ok(animation.frames > 0);
    assert.ok(animation.fps > 0);
  }
});

test('finite motions return to idle after their configured duration', () => {
  assert.equal(getMotionDuration('jump', 1), 8 / 11 * 1000);
  assert.equal(getMotionDuration('stretch', 2), 8 / (7 * 2) * 1000);
  assert.equal(getMotionDuration('walk', 1.4), 2600);
  assert.equal(getMotionDuration('run', 0.7), 2600);
});

test('idle and sustained sleep or sit motions do not schedule a return transition', () => {
  assert.equal(getMotionDuration('idle', 1), null);
  assert.equal(getMotionDuration('sleep', 1), null);
  assert.equal(getMotionDuration('sit', 1), null);
});

test('random idle antics follow the behavior setting threshold', () => {
  assert.equal(shouldPlayRandomIdle(1, 0.008), true);
  assert.equal(shouldPlayRandomIdle(1, 0.009), false);
  assert.equal(shouldPlayRandomIdle(5, 0.04), true);
  assert.equal(shouldPlayRandomIdle(5, 0.042), false);
});

test('random motion selection maps samples to the expected choices', () => {
  assert.equal(getRandomIdleMotion(0), 'stretch');
  assert.equal(getRandomIdleMotion(0.5), 'play_paws');
  assert.equal(getRandomIdleMotion(0.99), 'jump');
  assert.equal(getRandomPlayableMotion(0), 'jump');
  assert.equal(getRandomPlayableMotion(0.99), 'run');
});
