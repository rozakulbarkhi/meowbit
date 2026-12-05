# Meowbit

A small macOS desktop companion built with Tauri 2, React, TypeScript, Vite, and Canvas.

## Run

```sh
npm install
npm run tauri dev
```

To create a macOS app bundle and DMG:

```sh
npm run tauri build
```

The app and DMG are written under `src-tauri/target/release/bundle/`. On macOS, the project builds the `.app` with Tauri and creates the DMG directly from a staging folder with `hdiutil`, avoiding Tauri's temporary mounted-image step. The DMG contains the app and an Applications shortcut. For distribution outside a local development environment, configure a Developer ID signing identity and Apple notarization credentials before building. A local build without those credentials is not notarized and may be blocked by Gatekeeper on another Mac.

## Pet controls

- Click the cat for a paw play reaction; double-click to pick an animation.
- Drag the cat to move it. Its window position is restored on the next launch, and saved again when it moves or when you quit from the menu.
- Right-click for Play, Walk, Run, Sleep/Wake, Pause/Resume, Always on Top, Settings, and Quit.
- Hover near the top of the pet for quick settings and a flip control.
- The cat defaults to 100 px; settings scale it from 65% to 130%, alongside animation speed, random behavior, inactivity sleep, always-on-top, and opening after restart. Opening after restart is enabled on first launch and can be turned off in settings; it follows the macOS login item setting. (The app cannot open while the computer is shut down.)
- The pet's saved window position is restored within a connected display's work area. If a display was disconnected, Meowbit moves the window to the nearest available display. Work areas use physical coordinates, including negative origins for displays left of or above the primary display.
- When unpaused and outside settings or menus, the pet wanders along the bottom of its current display. Each trip starts with a 1.5-second walk; it switches to a faster run only when the destination remains farther than 30% of the display width. A jump may happen separately during a trip. Resting adds occasional ear, tail, blink, and look-around actions, with larger poses less frequent. Picking the pet up to drag it also triggers a jump; dragging temporarily pauses wandering. The speed setting controls its movement pace.
- Manual animation choices temporarily pause autonomous wandering; manually putting the pet to sleep keeps wandering paused until it is woken. Automatic pose changes share the same animation state as manual poses and do not reset the inactivity sleep timer.

## Runtime and performance

- Sprite frames are cached in a fixed 672 × 240 pixel canvas. Frame bounds ignore nearly transparent fringe pixels, then normalize to each animation's median visible height and align to a shared foot baseline. Walk and run receive a slight extra display scale to offset their narrower silhouettes.
- The visible canvas keeps its CSS dimensions as the layout source of truth and resizes its backing store to CSS size × device-pixel ratio, including Retina displays. Sprite drawing uses the fixed 672 × 240 coordinate space with high-quality image smoothing.
- A single canvas displays one active pose. Changing poses resets its frame clock and replaces the previous frame, keeping the character centered without sprite overlap.
- Canvas updates follow the active animation's frame rate and speed setting. Rendering pauses while the webview is hidden and while the settings panel or context menu is open.
- Autonomous walking advances the native window every 50 ms within the current display's horizontal work area. Position, window size, and display work areas are cached during movement; native position updates keep the cached position current, and resizing refreshes the size and display work areas. While resting, movement waits until the next walk phase instead of polling continuously. Dragging still checks and clamps the final position after the move.
- Prepared animation frames use 78 offscreen canvases. At 672 × 240 RGBA pixels each, their pixel buffers account for about 48.0 MiB (50.3 MB decimal) before browser/GPU overhead. This is a deliberate tradeoff: all poses are ready to draw without repeated per-frame image analysis. If memory pressure becomes measurable, the first option is to cache only the current pose and prepare other poses on demand.

## Reliability and diagnostics

- JavaScript errors and unhandled promise rejections are logged to the webview console with a `[Meowbit:<area>]` prefix. Image loading and preparation failures include the motion and asset URL; native API failures identify the operation. When diagnosing an issue, open the app's webview developer console and search for `Meowbit:`.
- The Tauri Content Security Policy allows local app content, inline styles used by React-rendered controls, local sprite assets, and Tauri IPC. It does not allow remote scripts or remote image sources. Update the policy deliberately if the app later adds a remote resource.
- Native window and autostart APIs are unavailable in a plain browser preview. Their rejected calls are reported for diagnosis; the desktop app is the supported runtime for those features.

## Tests

```sh
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

`npm test` covers animation metadata, motion durations, random autonomous walk/run/jump selection, drag-jump frames and return to idle, inactivity sleep thresholds, finite-motion timer firing and cleanup, normalized frame placement, canvas backing dimensions at standard and Retina pixel ratios, random motion selection, pose replacement and fallback, frame timing, single-canvas clearing and alignment, autonomous movement polling cadence, settings parsing, saved-position display-boundary logic, error-report formatting and global handler cleanup, and CSP restrictions. The Rust workspace currently has no Rust test cases. Run `npm run tauri build` to build the macOS `.app` and DMG.

Sprite source strips are in `assets/animations/`. Run `npm run assets:process` on macOS to regenerate the transparent RGBA strips in `public/assets/animations/`; this command also validates all 78 configured frames. The Canvas renderer loads those processed strips and crops each frame to its visible pixels. See [assets/README.md](assets/README.md) for the pipeline details.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the runtime component map, native boundary, asset flow, and failure handling.
