export type MovementPhase = 'moving' | 'resting';

export function getMovementPollDelay(
  blocked: boolean,
  phase: MovementPhase,
  phaseEndsAt: number,
  now: number,
): number {
  if (blocked) return 250;
  if (phase === 'moving') return 50;
  return Math.max(50, phaseEndsAt - now);
}
