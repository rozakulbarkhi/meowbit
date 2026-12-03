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
- Drag the cat to move it. Its window position and preferences are saved locally.
- Right-click for Play, Sleep/Wake, Always on Top, Settings, and Quit.
- Hover near the top of the pet for quick settings and a flip control.
- Settings include size, speed, random behavior, inactivity sleep, always-on-top, and launch at login.

The original strips remain in `assets/animations/`; Vite serves copies from `public/assets/animations/`. The Canvas renderer removes only bright, near-neutral pixels connected to each strip's edges, then crops each frame around its visible pixels. This preserves light fur enclosed by the character outline and avoids destructive edits to the source art.
