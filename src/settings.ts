export type Settings = {
  size: number;
  speed: number;
  alwaysOnTop: boolean;
  behavior: number;
  sleepAfter: number;
  login: boolean;
};

export type PetPosition = { x: number; y: number };
export type DisplayArea = { x: number; y: number; width: number; height: number };

export function clampPositionToDisplays(
  position: PetPosition,
  windowSize: { width: number; height: number },
  displays: DisplayArea[],
): PetPosition {
  if (displays.length === 0) return position;
  const windowRight = position.x + windowSize.width;
  const windowBottom = position.y + windowSize.height;
  const display = displays.reduce((best, candidate) => {
    const overlap = (area: DisplayArea) => Math.max(0, Math.min(windowRight, area.x + area.width) - Math.max(position.x, area.x))
      * Math.max(0, Math.min(windowBottom, area.y + area.height) - Math.max(position.y, area.y));
    const candidateOverlap = overlap(candidate);
    const bestOverlap = overlap(best);
    if (candidateOverlap > bestOverlap) return candidate;
    if (candidateOverlap === bestOverlap && bestOverlap === 0) {
      const centerX = position.x + windowSize.width / 2;
      const centerY = position.y + windowSize.height / 2;
      const distance = (area: DisplayArea) => Math.hypot(
        centerX - Math.max(area.x, Math.min(centerX, area.x + area.width)),
        centerY - Math.max(area.y, Math.min(centerY, area.y + area.height)),
      );
      if (distance(candidate) < distance(best)) return candidate;
    }
    return best;
  });
  const maxX = Math.max(display.x, display.x + display.width - windowSize.width);
  const maxY = Math.max(display.y, display.y + display.height - windowSize.height);
  return {
    x: Math.min(Math.max(position.x, display.x), maxX),
    y: Math.min(Math.max(position.y, display.y), maxY),
  };
}

export const defaultSettings: Settings = {
  size: 1,
  speed: 1,
  alwaysOnTop: true,
  behavior: 3,
  sleepAfter: 20,
  // Enable launch at login on first run so Meowbit returns after a restart.
  login: true,
};

export function parseSettings(raw: string | null): Settings {
  let saved: Partial<Settings>;
  try {
    saved = JSON.parse(raw || '{}') as Partial<Settings>;
  } catch {
    saved = {};
  }

  return {
    size: typeof saved.size === 'number' && saved.size >= 0.65 && saved.size <= 1.3 ? saved.size : defaultSettings.size,
    speed: typeof saved.speed === 'number' && saved.speed >= 0.6 && saved.speed <= 1.7 ? saved.speed : defaultSettings.speed,
    alwaysOnTop: typeof saved.alwaysOnTop === 'boolean' ? saved.alwaysOnTop : defaultSettings.alwaysOnTop,
    behavior: typeof saved.behavior === 'number' && saved.behavior >= 1 && saved.behavior <= 5 ? saved.behavior : defaultSettings.behavior,
    sleepAfter: typeof saved.sleepAfter === 'number' && saved.sleepAfter >= 0 && saved.sleepAfter <= 60 ? saved.sleepAfter : defaultSettings.sleepAfter,
    login: typeof saved.login === 'boolean' ? saved.login : defaultSettings.login,
  };
}

export function parsePosition(raw: string | null): PetPosition | null {
  try {
    const position = JSON.parse(raw || 'null') as Partial<PetPosition> | null;
    return position && Number.isFinite(position.x) && Number.isFinite(position.y)
      ? { x: position.x!, y: position.y! }
      : null;
  } catch {
    return null;
  }
}
