export type WalkStep = { x: number; remaining: number };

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
