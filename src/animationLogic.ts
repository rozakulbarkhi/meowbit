import { animations, type Motion } from './animations.ts';

const randomIdleMotions: Motion[] = ['stretch', 'play_paws', 'jump'];
const playableMotions: Motion[] = ['jump', 'play_paws', 'stretch', 'sit', 'walk', 'run'];

export function getMotionDuration(motion: Motion, speed: number): number | null {
  if (motion === 'sit' || (animations[motion].loops && motion !== 'walk' && motion !== 'run')) return null;
  if (motion === 'walk' || motion === 'run') return 2600;
  return animations[motion].frames / (animations[motion].fps * speed) * 1000;
}

export function shouldPlayRandomIdle(behavior: number, random: number): boolean {
  return random < 0.025 * behavior / 3;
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
  const frame = Math.floor((elapsedMs / 1000) * animations[motion].fps * speed);
  return animations[motion].loops ? frame % frameCount : Math.min(frame, frameCount - 1);
}

export function renderPoseFrame(
  context: CanvasRenderingContext2D,
  frame: CanvasImageSource,
  flip: boolean,
): void {
  context.clearRect(0, 0, 240, 240);
  context.save();
  context.translate(120, 0);
  context.scale(flip ? -1 : 1, 1);
  context.drawImage(frame, -120, 0, 240, 240);
  context.restore();
}
