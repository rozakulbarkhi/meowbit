import { animations, type Motion } from './animations.ts';

const randomIdleMotions: Motion[] = ['look_around', 'stretch', 'play_paws'];
const playableMotions: Motion[] = ['jump', 'play_paws', 'stretch', 'sit', 'walk', 'run'];
const idleFidgetChance = 0.18;

export function getMotionDuration(motion: Motion, speed: number): number | null {
  if (motion === 'sit' || (animations[motion].loops && motion !== 'walk' && motion !== 'run')) return null;
  if (motion === 'walk' || motion === 'run') return 2600;
  return animations[motion].frames / (animations[motion].fps * speed) * 1000;
}

export function getMotionTransition(
  motion: Motion,
  speed: number,
): { durationMs: number; nextMotion: Motion } | null {
  const durationMs = getMotionDuration(motion, speed);
  return durationMs === null ? null : { durationMs, nextMotion: 'idle' };
}

export function getInactivityMotion(
  motion: Motion,
  elapsedMs: number,
  sleepAfterMinutes: number,
): Motion | null {
  return sleepAfterMinutes > 0 && elapsedMs >= sleepAfterMinutes * 60_000 && motion !== 'sleep'
    ? 'sleep'
    : null;
}

export function scheduleMotionTransition(
  motion: Motion,
  speed: number,
  onTransition: (motion: Motion) => void,
  schedule: (callback: () => void, delayMs: number) => number = window.setTimeout.bind(window),
  cancel: (timer: number) => void = window.clearTimeout.bind(window),
  autonomous = false,
): () => void {
  if (autonomous) return () => {};
  const transition = getMotionTransition(motion, speed);
  if (transition === null) return () => {};
  const timer = schedule(() => onTransition(transition.nextMotion), transition.durationMs);
  return () => cancel(timer);
}

export function shouldPlayRandomIdle(behavior: number, random: number): boolean {
  return random < 0.025 * behavior / 3;
}

export function getAutonomousIdleMotion(triggerRandom: number, behavior: number, motionRandom: number): Motion | null {
  const trigger = Math.min(1 - Number.EPSILON, Math.max(0, triggerRandom));
  if (trigger < idleFidgetChance) return 'idle_fidget';
  const majorMotionRandom = (trigger - idleFidgetChance) / (1 - idleFidgetChance);
  return shouldPlayRandomIdle(behavior, majorMotionRandom) ? getRandomIdleMotion(motionRandom) : null;
}

export function getRandomIdleMotion(random: number): Motion {
  return randomIdleMotions[Math.floor(random * randomIdleMotions.length)];
}

export function getRandomPlayableMotion(random: number): Motion {
  return playableMotions[Math.floor(random * playableMotions.length)];
}

export function getActiveMotion(motion: Motion, frames: Partial<Record<Motion, readonly unknown[]>>): Motion {
  return (frames[motion]?.length ?? 0) > 0 ? motion : 'idle';
}

export function getAnimationFrameIndex(elapsedMs: number, motion: Motion, speed: number, frameCount: number): number {
  // Sleep is a held pose: the sprite strip may contain subtle breathing or
  // transition frames, but the pet should stay visually still while asleep.
  if (motion === 'sleep') return 0;
  // The sit strip is a standing-to-sitting transition. Show its settled pose
  // directly so a stationary pet does not appear to keep moving.
  if (motion === 'sit') return Math.max(0, frameCount - 1);
  const frame = Math.floor((elapsedMs / 1000) * animations[motion].fps * speed);
  return animations[motion].loops ? frame % frameCount : Math.min(frame, frameCount - 1);
}

export function getNormalizedFramePlacement(
  contentWidth: number,
  contentHeight: number,
  canvasWidth = 672,
  canvasHeight = 240,
  referenceHeight = contentHeight,
): { x: number; y: number; width: number; height: number } {
  const scale = canvasHeight / referenceHeight;
  const width = contentWidth * scale;
  const height = contentHeight * scale;
  return { x: (canvasWidth - width) / 2, y: canvasHeight - height, width, height };
}

export function getCanvasBackingSize(
  cssWidth: number,
  cssHeight: number,
  devicePixelRatio: number,
): { width: number; height: number } {
  const ratio = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  return {
    width: Math.max(1, Math.round(cssWidth * ratio)),
    height: Math.max(1, Math.round(cssHeight * ratio)),
  };
}

export function renderPoseFrame(
  context: CanvasRenderingContext2D,
  frame: CanvasImageSource,
  flip: boolean,
): void {
  context.clearRect(0, 0, 672, 240);
  context.save();
  context.translate(336, 0);
  context.scale(flip ? -1 : 1, 1);
  context.drawImage(frame, -336, 0, 672, 240);
  context.restore();
}
