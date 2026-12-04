# Meowbit sprite assets

`animations/` contains the authored strips; `run.png` was regenerated for Phase 9 and exported at 4344 × 1448. The app loads processed RGBA copies from `../public/assets/animations/`.

## Process and validate

Run `npm run assets:process` on macOS to rebuild the public strips. The Swift pipeline removes bright, near-neutral pixels connected to strip boundaries and clears red/yellow fringe pixels from `walk.png` and `run.png`, preserving enclosed light fur and existing alpha. It checks that every configured frame has visible pixels, transparent pixels, and clear top and bottom edges. The command fails if any frame does not meet those checks.

The current authored metadata defines 62 frames across eight strips. Because some strips divide into half-pixel frame widths, slicing uses proportional boundaries. At render time, secondary connected shapes that touch a frame's vertical edge are removed to prevent detached parts of neighboring poses from appearing in that frame; the main pose and interior accents are retained. Each visible frame is then height-normalized into a 672 × 240 canvas and bottom-aligned. The tallest pose sets the scale so tall frames remain inside the canvas. See `metadata/animations.json` for source dimensions and the processed validation status.
