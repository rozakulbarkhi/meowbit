import assert from 'node:assert/strict';
import test from 'node:test';
import { animations, MOTIONS } from '../src/animations.ts';
import {
  getActiveMotion,
  getAnimationFrameIndex,
  getCanvasBackingSize,
  getInactivityMotion,
  getMotionDuration,
  getMotionTransition,
  getNormalizedFramePlacement,
  getAutonomousIdleMotion,
  getRandomIdleMotion,
  getRandomPlayableMotion,
  renderPoseFrame,
  scheduleMotionTransition,
  shouldPlayRandomIdle,
} from '../src/animationLogic.ts';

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

test('autonomous movement poses do not time out while movement is still active', () => {
  for (const motion of ['walk', 'run', 'jump'] as const) {
    let transitioned = false;
    const schedule = () => { transitioned = true; return 1; };
    const cleanup = scheduleMotionTransition(motion, 1, () => { transitioned = true; }, schedule, () => {}, true);

    assert.equal(transitioned, false, `${motion} should stay active during movement`);
    cleanup();
  }
});

test('a drag jump plays once and then returns to idle', () => {
  const jumpTransition = getMotionTransition('jump', 1);
  assert.deepEqual(jumpTransition, { durationMs: 8 / 11 * 1000, nextMotion: 'idle' });
  assert.equal(getAnimationFrameIndex(0, 'jump', 1, animations.jump.frames), 0);
  assert.equal(getAnimationFrameIndex(jumpTransition!.durationMs, 'jump', 1, animations.jump.frames), 7);
});

test('run loops cleanly and its timed transition returns to idle', () => {
  const availableFrames = { idle: Array(6), run: Array(8) };
  let currentMotion = getActiveMotion('idle', availableFrames);
  assert.equal(currentMotion, 'idle');
  currentMotion = getActiveMotion('run', availableFrames);
  assert.equal(currentMotion, 'run');
  assert.equal(getAnimationFrameIndex(0, 'run', 1, 8), 0);
  assert.equal(getAnimationFrameIndex(8 / 13 * 1000, 'run', 1, 8), 0);
  assert.equal(getAnimationFrameIndex(2600, 'run', 1, 8), 1);
  const transition = getMotionTransition(currentMotion, 1);
  assert.deepEqual(transition, { durationMs: 2600, nextMotion: 'idle' });
  currentMotion = transition!.nextMotion;
  assert.equal(getActiveMotion(currentMotion, availableFrames), 'idle');
});

test('frame normalization keeps the same character height and aligns feet across poses', () => {
  const compactPose = getNormalizedFramePlacement(100, 100);
  const stretchedPose = getNormalizedFramePlacement(200, 100);

  assert.equal(compactPose.height, 240);
  assert.equal(stretchedPose.height, 240);
  assert.equal(compactPose.y + compactPose.height, 240);
  assert.equal(stretchedPose.y + stretchedPose.height, 240);
  assert.equal(compactPose.x, 216);
  assert.equal(stretchedPose.x, 96);
});

test('animation reference height keeps its median scale while preserving frame height changes', () => {
  const referenceFrame = getNormalizedFramePlacement(120, 200, 672, 240, 200);
  const stretchedFrame = getNormalizedFramePlacement(140, 230, 672, 240, 200);

  assert.equal(referenceFrame.height, 240);
  assert.equal(stretchedFrame.height, 276);
  assert.equal(referenceFrame.y + referenceFrame.height, 240);
  assert.equal(stretchedFrame.y + stretchedFrame.height, 240);
  assert.equal(referenceFrame.x, 264);
  assert.equal(stretchedFrame.x, 252);
});

test('canvas backing dimensions track CSS size at standard and Retina pixel ratios', () => {
  assert.deepEqual(getCanvasBackingSize(280, 100, 1), { width: 280, height: 100 });
  assert.deepEqual(getCanvasBackingSize(280, 100, 2), { width: 560, height: 200 });
  assert.deepEqual(getCanvasBackingSize(280, 100, 2.5), { width: 700, height: 250 });
});

test('canvas backing dimensions round fractional CSS pixels and use a safe ratio fallback', () => {
  assert.deepEqual(getCanvasBackingSize(279.6, 99.4, 2), { width: 559, height: 199 });
  assert.deepEqual(getCanvasBackingSize(0, 0, 0), { width: 1, height: 1 });
  assert.deepEqual(getCanvasBackingSize(10, 5, Number.NaN), { width: 10, height: 5 });
});

test('idle and sustained sleep or sit motions do not schedule a return transition', () => {
  assert.equal(getMotionDuration('idle', 1), null);
  assert.equal(getMotionDuration('sleep', 1), null);
  assert.equal(getMotionDuration('sit', 1), null);
});

test('inactivity sleeps only after the configured delay and never wakes a sleeping pose', () => {
  assert.equal(getInactivityMotion('idle', 59_999, 1), null);
  assert.equal(getInactivityMotion('idle', 60_000, 1), 'sleep');
  assert.equal(getInactivityMotion('walk', 120_000, 2), 'sleep');
  assert.equal(getInactivityMotion('idle', 600_000, 0), null);
  assert.equal(getInactivityMotion('sleep', 600_000, 1), null);
});

test('finite motion transition timer fires once and cleanup cancels a pending transition', () => {
  const timers = new Map<number, () => void>();
  let nextId = 1;
  let delay = 0;
  let transitioned: string | null = null;
  const schedule = (callback: () => void, delayMs: number) => {
    delay = delayMs;
    const id = nextId++;
    timers.set(id, callback);
    return id;
  };
  const cancel = (id: number) => { timers.delete(id); };
  const cleanup = scheduleMotionTransition('jump', 1, (motion) => { transitioned = motion; }, schedule, cancel);

  assert.equal(delay, 8 / 11 * 1000);
  assert.equal(timers.size, 1);
  const [timerId, callback] = [...timers.entries()][0];
  timers.delete(timerId);
  callback();
  assert.equal(transitioned, 'idle');
  cleanup();
  assert.equal(timers.size, 0, 'completed timeout is no longer pending');

  transitioned = null;
  const cancelPending = scheduleMotionTransition('run', 1, (motion) => { transitioned = motion; }, schedule, cancel);
  cancelPending();
  assert.equal(timers.size, 0);
  assert.equal(transitioned, null);
});

test('random idle antics follow the behavior setting threshold', () => {
  assert.equal(shouldPlayRandomIdle(1, 0.008), true);
  assert.equal(shouldPlayRandomIdle(1, 0.009), false);
  assert.equal(shouldPlayRandomIdle(5, 0.04), true);
  assert.equal(shouldPlayRandomIdle(5, 0.042), false);
});

test('idle selects subtle fidgets more often than larger actions at varied checks', () => {
  assert.equal(getAutonomousIdleMotion(0.1, 3, 0), 'idle_fidget');
  assert.equal(getAutonomousIdleMotion(0.19, 3, 0), 'look_around');
  assert.equal(getAutonomousIdleMotion(0.5, 3, 0.5), null);
  assert.equal(getAutonomousIdleMotion(0.99, 3, 0.5), null);
});

test('random motion selection maps samples to the expected choices', () => {
  assert.equal(getRandomIdleMotion(0), 'look_around');
  assert.equal(getRandomIdleMotion(0.5), 'stretch');
  assert.equal(getRandomIdleMotion(0.99), 'play_paws');
  assert.equal(getRandomPlayableMotion(0), 'jump');
  assert.equal(getRandomPlayableMotion(0.99), 'run');
});

test('pose selection replaces the previous pose and falls back only when frames are unavailable', () => {
  const frames = { idle: [{ id: 'idle' }], jump: [{ id: 'jump' }] };
  assert.equal(getActiveMotion('jump', frames), 'jump');
  assert.equal(getActiveMotion('sleep', frames), 'idle');
});

test('each pose starts on its first frame and finite poses hold their last frame', () => {
  assert.equal(getAnimationFrameIndex(0, 'jump', 1, 8), 0);
  assert.equal(getAnimationFrameIndex(100_000, 'jump', 1, 8), 7);
  assert.equal(getAnimationFrameIndex(800, 'walk', 1, 8), 0);
  assert.equal(getAnimationFrameIndex(10_000, 'sleep', 1, 8), 0);
});

test('the seated pose stays still while walk and run keep cycling', () => {
  const seatedFrames = [0, 200, 400, 600, 1000].map((elapsed) =>
    getAnimationFrameIndex(elapsed, 'sit', 1, animations.sit.frames));
  assert.deepEqual(seatedFrames, Array(5).fill(animations.sit.frames - 1));

  assert.notEqual(getAnimationFrameIndex(0, 'walk', 1, animations.walk.frames), getAnimationFrameIndex(200, 'walk', 1, animations.walk.frames));
  assert.notEqual(getAnimationFrameIndex(0, 'run', 1, animations.run.frames), getAnimationFrameIndex(200, 'run', 1, animations.run.frames));
});

test('pose drawing clears the canvas and uses one stable centered frame box', () => {
  const calls: unknown[][] = [];
  const context = {
    clearRect: (...args: number[]) => calls.push(['clearRect', ...args]),
    save: () => calls.push(['save']),
    translate: (...args: number[]) => calls.push(['translate', ...args]),
    scale: (...args: number[]) => calls.push(['scale', ...args]),
    drawImage: (...args: unknown[]) => calls.push(['drawImage', ...args]),
    restore: () => calls.push(['restore']),
  } as unknown as CanvasRenderingContext2D;
  const frame = {} as CanvasImageSource;

  renderPoseFrame(context, frame, false);
  renderPoseFrame(context, frame, true);

  assert.deepEqual(calls.filter(([name]) => name === 'clearRect'), [
    ['clearRect', 0, 0, 672, 240],
    ['clearRect', 0, 0, 672, 240],
  ]);
  assert.deepEqual(calls.filter(([name]) => name === 'drawImage'), [
    ['drawImage', frame, -336, 0, 672, 240],
    ['drawImage', frame, -336, 0, 672, 240],
  ]);
  assert.deepEqual(calls.filter(([name]) => name === 'scale'), [
    ['scale', 1, 1],
    ['scale', -1, 1],
  ]);
});
