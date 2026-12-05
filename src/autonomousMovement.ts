export type WalkStep = { x: number; remaining: number };
export type MovementMotion = 'walk' | 'run' | 'jump';

export const WALKING_LEAD_IN_MS = 1500;

export function getLocomotionMotion(
  distanceRemaining: number,
  elapsedMovingMs: number,
  runThreshold: number,
): 'walk' | 'run' {
  return elapsedMovingMs >= WALKING_LEAD_IN_MS && distanceRemaining > runThreshold ? 'run' : 'walk';
}

export function shouldJumpDuringTrip(random = Math.random()): boolean {
  return Math.min(1 - Number.EPSILON, Math.max(0, random)) < 0.08;
}

export function chooseWalkTarget(minX: number, maxX: number, random = Math.random): number {
  return minX + random() * Math.max(0, maxX - minX);
}

export function getWalkStep(
  currentX: number,
  targetX: number,
  minX: number,
  maxX: number,
  speed: number,
  deltaSeconds: number,
): WalkStep {
  const boundedTarget = Math.min(maxX, Math.max(minX, targetX));
  const remaining = boundedTarget - currentX;
  const distance = Math.min(Math.abs(remaining), 72 * speed * Math.max(0, deltaSeconds));
  const x = Math.min(maxX, Math.max(minX, currentX + Math.sign(remaining) * distance));
  return { x, remaining: boundedTarget - x };
}
