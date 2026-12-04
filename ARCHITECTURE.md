# Meowbit architecture

Meowbit is a single-window macOS desktop pet. The frontend is a React/TypeScript application rendered in a Tauri webview. React owns settings and interaction state; Tauri owns the native window, monitor integration, and login-item integration.

## Runtime map

- `src/main.tsx` installs global JavaScript error and unhandled-rejection reporting, then mounts `App`.
- `src/App.tsx` coordinates settings, context menu, dragging, display-boundary correction, autonomous window movement with randomized walk, run, and jump poses, and native APIs. Window operations go through `@tauri-apps/api/window`; launch-at-login goes through the autostart plugin.
- `src/usePetAnimation.ts` owns the pet's current pose and activity/sleep timing. `src/autonomousMovement.ts` and `src/movementTiming.ts` hold movement calculations separate from React effects.
- `src/PetCanvas.tsx` loads processed sprite strips, analyzes visible frame bounds once, prepares normalized frames, and draws the active pose to the visible canvas. `src/animationLogic.ts` contains frame selection and drawing calculations.
- `src/settings.ts` parses persisted settings and clamps saved window positions to current display work areas.
- `src-tauri/src/lib.rs` initializes the autostart plugin and applies macOS-specific window setup. `src-tauri/capabilities/default.json` limits frontend permissions to the operations the pet uses.

## macOS Spaces and fullscreen

Meowbit uses one Tauri window labeled `main`. On macOS, startup converts that existing window in place to a nonactivating utility `NSPanel`; it does not create another webview or pet window. The panel preserves the window's style and uses collection behavior flags `CanJoinAllSpaces` and `CanJoinAllApplications` so it can join regular Spaces and eligible fullscreen Spaces belonging to other apps. To stay above another app's fullscreen Space, the panel uses window level 5, slightly above Tauri's normal floating level. Cross-app collection opts the panel out of Stage Manager's window layout.

The panel is configured before it is shown. Space changes leave the same native panel and webview alive, so animation and movement state continue. Meowbit does not create a copy for each physical display: it remains one window on its current display, with the existing position and display-boundary handling.

## Asset and rendering flow

Authored strips in `assets/animations/` are processed into transparent RGBA strips in `public/assets/animations/` by `scripts/process-sprites.swift`. The frontend loads one strip per motion, crops each frame using pixels with alpha above 16 so faint fringe pixels do not shrink the character, and normalizes against that animation's median visible height. Frames are bottom-aligned in a shared 672 × 240 canvas; walk and run get a small additional display scale because their silhouettes are narrower. A single visible canvas draws one prepared frame at a time and adjusts its backing resolution for the display's device-pixel ratio.

The current metadata defines 62 frames, so prepared canvases hold approximately 38.2 MiB of raw RGBA pixels. Browser and graphics-driver overhead adds to that estimate. This eager cache avoids repeating image analysis during pose changes. Measure actual app memory before changing the strategy; lazy preparation trades memory for work during first use of each pose.

## Security and failure reporting

The CSP lives in `src-tauri/tauri.conf.json`. It restricts scripts to the local app, allows inline styles required by the current React UI, allows packaged sprite assets, and permits Tauri IPC. Capabilities live in `src-tauri/capabilities/default.json`; add a permission there when introducing a native operation, and keep the CSP aligned with any new resource source.

`src/errorReporting.ts` formats operational failures as `[Meowbit:<area>]` console errors. Global `error` and `unhandledrejection` listeners cover uncaught frontend failures. Sprite load/prepare errors include the motion and URL. Native API calls report the operation and useful state where available. The app currently reports these errors to the webview developer console; it does not write a persistent diagnostic log. `tests/errorReporting.test.ts` covers message formatting, non-`Error` rejections, and listener cleanup; `tests/securityConfig.test.ts` checks the active CSP directives.
