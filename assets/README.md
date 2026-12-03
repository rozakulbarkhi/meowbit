# Cat Desktop Pet — Pixel Art Assets

Draft asset pack generated from the supplied cat photographs.

## Contents

- `reference/`: character overview images.
- `animations/`: one original generated strip per animation.
- `metadata/animations.json`: frame-count estimates, source dimensions, and suggested playback settings.

## Important status

This is an organized **draft**, not yet a production-ready sprite pack. The generated images are kept unchanged. Most strips have a checkerboard or white background baked into RGB pixels rather than real transparency. The walking strip has an alpha channel but may contain edge artifacts. Frame boundaries, consistent cell dimensions, and pivots have not yet been validated.

Before using these in the desktop app, the next asset-prep step is to remove backgrounds carefully, inspect each frame, slice the strips into individual frames, and normalize canvas size/pivot. Avoid automatic white-background removal without visual inspection because the cat's fur is also white/cream.

## Suggested animation playback

Use the metadata as starting values only. Tune FPS after reviewing the animation in motion. Idle, sleep, and sit should generally play more slowly than walk/run.
