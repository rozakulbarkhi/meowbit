export const MOTIONS = ['idle', 'idle_fidget', 'look_around', 'walk', 'run', 'sit', 'sleep', 'jump', 'play_paws', 'stretch'] as const;

export type Motion = (typeof MOTIONS)[number];

type AnimationMetadata = {
  frames: number;
  fps: number;
  loops: boolean;
};

// Authored strip frame counts and playback rates used by the canvas renderer.
export const animations = {
  idle: { frames: 6, fps: 4, loops: true },
  idle_fidget: { frames: 8, fps: 6, loops: false },
  look_around: { frames: 8, fps: 5, loops: false },
  walk: { frames: 8, fps: 10, loops: true },
  run: { frames: 8, fps: 13, loops: true },
  sit: { frames: 8, fps: 5, loops: false },
  sleep: { frames: 8, fps: 4, loops: true },
  jump: { frames: 8, fps: 11, loops: false },
  play_paws: { frames: 8, fps: 10, loops: false },
  stretch: { frames: 8, fps: 7, loops: false },
} satisfies Record<Motion, AnimationMetadata>;
