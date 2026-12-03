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

## Pet controls

- Click the cat for a paw play reaction; double-click to pick an animation.
- Drag the cat to move it. Its window position is restored on the next launch, and saved again when it moves or when you quit from the menu.
- Right-click for Play, Walk, Run, Sleep/Wake, Pause/Resume, Always on Top, Settings, and Quit.
- Hover near the top of the pet for quick settings and a flip control.
- The cat defaults to 100 px; settings scale it from 65% to 130%, alongside animation speed, random behavior, inactivity sleep, always-on-top, and launch at login. Preferences are saved locally; launch-at-login follows the macOS login item setting.

## Tests

Run `npm test` to check animation metadata, motion durations, idle transitions, random motion selection, and settings/position persistence validation.

Original sprite strips remain unchanged in `assets/animations/`. Run `npm run assets:process` on macOS to regenerate the transparent RGBA strips in `public/assets/animations/`; this command also validates all 62 configured frames. The Canvas renderer loads those processed strips and crops each frame to its visible pixels. See [assets/README.md](assets/README.md) for the pipeline details.
