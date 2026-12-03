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
