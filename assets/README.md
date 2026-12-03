# Meowbit sprite assets

`animations/` contains the untouched source strips. The app loads processed RGBA copies from `../public/assets/animations/`.

## Process and validate

Run `npm run assets:process` on macOS to rebuild the public strips. The Swift pipeline removes only bright, near-neutral pixels connected to the strip boundary, preserving enclosed light fur and the walking strip's existing alpha. It checks that every configured frame has visible pixels, transparent pixels, and clear top and bottom edges. The command fails if any frame does not meet those checks.

The current authored metadata defines 62 frames across eight strips. Because some strips divide into half-pixel frame widths, slicing uses proportional boundaries. See `metadata/animations.json` for source dimensions and the processed validation status.
