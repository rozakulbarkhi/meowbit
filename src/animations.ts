export const MOTIONS = ['idle', 'walk', 'run', 'sit', 'sleep', 'jump', 'play_paws', 'stretch'] as const;

export type Motion = (typeof MOTIONS)[number];

type AnimationMetadata = {
  frames: number;
  fps: number;
  loops: boolean;
};

// These values preserve the frame slicing and playback behavior already used by the app.
export const animations = {
  idle: { frames: 6, fps: 4, loops: true },
  walk: { frames: 8, fps: 10, loops: true },
  run: { frames: 8, fps: 13, loops: true },
  sit: { frames: 8, fps: 5, loops: false },
  sleep: { frames: 8, fps: 4, loops: true },
  jump: { frames: 8, fps: 11, loops: false },
  play_paws: { frames: 8, fps: 10, loops: false },
  stretch: { frames: 8, fps: 7, loops: false },
} satisfies Record<Motion, AnimationMetadata>;
