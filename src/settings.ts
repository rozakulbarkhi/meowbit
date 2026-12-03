export type Settings = {
  size: number;
  speed: number;
  alwaysOnTop: boolean;
  behavior: number;
  sleepAfter: number;
  login: boolean;
};

export type PetPosition = { x: number; y: number };

export const defaultSettings: Settings = {
  size: 1,
  speed: 1,
  alwaysOnTop: true,
  behavior: 3,
  sleepAfter: 20,
  login: false,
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
