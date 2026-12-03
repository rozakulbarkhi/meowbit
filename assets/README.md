# Meowbit sprite assets

`animations/` contains the authored strips; `run.png` was regenerated for Phase 9 and exported at 4344 × 1448. The app loads processed RGBA copies from `../public/assets/animations/`.

## Process and validate

Run `npm run assets:process` on macOS to rebuild the public strips. The Swift pipeline removes bright, near-neutral pixels connected to strip boundaries and clears red/yellow fringe pixels from `run.png`, preserving enclosed light fur and existing alpha. It checks that every configured frame has visible pixels, transparent pixels, and clear top and bottom edges. The command fails if any frame does not meet those checks.

The current authored metadata defines 62 frames across eight strips. Because some strips divide into half-pixel frame widths, slicing uses proportional boundaries. At render time, every visible frame is height-normalized into a 672 × 240 canvas and bottom-aligned so character scale and foot baseline stay consistent. See `metadata/animations.json` for source dimensions and the processed validation status.
