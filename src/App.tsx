import { useCallback, useEffect, useRef, useState } from 'react';
import { availableMonitors, getCurrentWindow, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import PetCanvas from './PetCanvas';
import usePetAnimation from './usePetAnimation';
import { chooseWalkTarget, getLocomotionMotion, getWalkStep, shouldJumpDuringTrip } from './autonomousMovement';
import { getMovementPollDelay } from './movementTiming';
import { clampPositionToDisplays, defaultSettings, parsePosition, parseSettings, type Settings } from './settings';
import { reportError } from './errorReporting';

type Menu = { x: number; y: number } | null;
const petWindow = getCurrentWindow();
const autostartMigrationKey = 'mewbit-autostart-initialized';

async function fitWindowToDisplay(position?: { x: number; y: number }) {
  try {
    const [monitors, size, current] = await Promise.all([
      availableMonitors(), petWindow.outerSize(), position ? Promise.resolve(position) : petWindow.outerPosition(),
    ]);
    const fitted = clampPositionToDisplays(current, size, monitors.map(({ workArea }) => ({
      x: workArea.position.x, y: workArea.position.y, width: workArea.size.width, height: workArea.size.height,
    })));
    if (fitted.x !== current.x || fitted.y !== current.y) await petWindow.setPosition(new PhysicalPosition(fitted.x, fitted.y));
    localStorage.setItem('mewbit-position', JSON.stringify(fitted));
  } catch (error) { reportError('window-fit', error); }
}

function loadSettings(): Settings {
  try { return parseSettings(localStorage.getItem('mewbit-settings')); }
  catch { return defaultSettings; }
}

function loadPosition(): { x: number; y: number } | null {
  try { return parsePosition(localStorage.getItem('mewbit-position')); }
  catch { return null; }
}

export default function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [menu, setMenu] = useState<Menu>(null);
  const [panel, setPanel] = useState(false);
  const [paused, setPaused] = useState(false);
  const [flip, setFlip] = useState(false);
  const [loginError, setLoginError] = useState(false);
  const down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const draggingUntil = useRef(0);
  const manualPoseUntil = useRef(0);
  const movingAutomatically = useRef(false);
  const expectedAutoPosition = useRef<{ x: number; y: number } | null>(null);
  const windowPosition = useRef<{ x: number; y: number } | null>(null);
  const windowSize = useRef<{ width: number; height: number } | null>(null);
  const workAreas = useRef<Array<{ x: number; y: number; width: number; height: number }> | null>(null);
  const { motion, setPose, setAutomaticPose, recordActivity, playRandom, toggleSleep } = usePetAnimation({
    behavior: settings.behavior,
    sleepAfter: settings.sleepAfter,
    speed: settings.speed,
    paused: paused || panel || Boolean(menu),
  });

  const savePosition = useCallback(async () => {
    await fitWindowToDisplay();
  }, []);
  const update = (key: keyof Settings, value: number | boolean) => setSettings((s) => ({ ...s, [key]: value }));
  const setManualPose = (pose: Parameters<typeof setPose>[0]) => {
    manualPoseUntil.current = Date.now() + 4000;
    setPose(pose);
  };
  const playManualRandom = () => {
    manualPoseUntil.current = Date.now() + 4000;
    playRandom();
  };
  const toggleManualSleep = () => {
    // Manual sleep is sustained, so wandering stays paused until the user wakes
    // the pet. Waking it resumes the normal short interaction grace period.
    manualPoseUntil.current = motion === 'sleep' ? Date.now() + 4000 : Number.POSITIVE_INFINITY;
    toggleSleep();
  };

  useEffect(() => {
    try { localStorage.setItem('mewbit-settings', JSON.stringify(settings)); } catch (error) { reportError('settings-storage', error); }
    void petWindow.setAlwaysOnTop(settings.alwaysOnTop).catch((error) => reportError('window-always-on-top', error, { enabled: settings.alwaysOnTop }));
  }, [settings]);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let boundaryTimer = 0;
    let cancelled = false;
    (async () => {
      try {
        const position = loadPosition();
        await fitWindowToDisplay(position ?? undefined);
        const [actualPosition, actualSize, monitors] = await Promise.all([
          petWindow.outerPosition(), petWindow.outerSize(), availableMonitors(),
        ]);
        windowPosition.current = { x: actualPosition.x, y: actualPosition.y };
        windowSize.current = { width: actualSize.width, height: actualSize.height };
        workAreas.current = monitors.map(({ workArea }) => ({
          x: workArea.position.x, y: workArea.position.y, width: workArea.size.width, height: workArea.size.height,
        }));
        const stopListening = await petWindow.onMoved(({ payload }) => {
          windowPosition.current = { x: payload.x, y: payload.y };
          window.clearTimeout(boundaryTimer);
          const expected = expectedAutoPosition.current;
          const isAutoMove = movingAutomatically.current || (expected && Math.abs(payload.x - expected.x) <= 2 && Math.abs(payload.y - expected.y) <= 2);
          if (isAutoMove) expectedAutoPosition.current = null;
          else draggingUntil.current = Date.now() + 500;
          // Programmatic movement already follows the cached work area. Only
          // user initiated moves need a monitor boundary correction.
          if (!isAutoMove) boundaryTimer = window.setTimeout(() => { void fitWindowToDisplay(payload); }, 120);
        });
        if (cancelled) stopListening(); else unlisten = stopListening;
        const stopResizing = await petWindow.onResized(async () => {
          try {
            const [size, monitors] = await Promise.all([petWindow.outerSize(), availableMonitors()]);
            windowSize.current = { width: size.width, height: size.height };
            workAreas.current = monitors.map(({ workArea }) => ({
              x: workArea.position.x, y: workArea.position.y, width: workArea.size.width, height: workArea.size.height,
            }));
          } catch (error) { reportError('window-resized', error); }
        });
        if (cancelled) stopResizing();
        else {
          const previousUnlisten = unlisten;
          unlisten = () => { previousUnlisten?.(); stopResizing(); };
        }
        try {
          let enabled = await isAutostartEnabled();
          // Enable by default on first run and migrate existing installs once.
          // After that, the OS login item is the source of truth and users can
          // turn it off without the next launch switching it back on.
          const migrated = localStorage.getItem(autostartMigrationKey) === 'true';
          if (!enabled && (!migrated || settings.login)) {
            await enableAutostart();
            enabled = true;
          }
          localStorage.setItem(autostartMigrationKey, 'true');
          if (!cancelled) setSettings((s) => ({ ...s, login: enabled }));
        } catch (error) {
          reportError('autostart-initialization', error);
          if (!cancelled) setLoginError(true);
        }
      } catch (error) { reportError('native-initialization', error); }
    })();
    return () => { cancelled = true; window.clearTimeout(boundaryTimer); unlisten?.(); };
  }, [savePosition]);

  // Move the native window along the bottom of its current monitor. Position is
  // advanced in small steps, so movement poses follow the actual window motion.
  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let phase: 'moving' | 'resting' = 'resting';
    let targetX = 0;
    let locomotionMotion: 'walk' | 'run' = 'walk';
    let displayedMovementMotion: 'walk' | 'run' | 'jump' = 'walk';
    let jumpEndsAt = 0;
    let jumpAt = 0;
    let jumpPending = false;
    let lastTime = performance.now();
    let movementStartedAt = lastTime;
    let phaseEndsAt = lastTime + 1800;
    const chooseRest = () => {
      const choices: Array<'idle' | 'sit' | 'sleep'> = ['idle', 'idle', 'sit', 'sleep'];
      const next = choices[Math.floor(Math.random() * choices.length)];
      setAutomaticPose(next);
      phase = 'resting';
      phaseEndsAt = performance.now() + 1800 + Math.random() * 5200;
    };
    const tick = async () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const blocked = paused || panel || Boolean(menu) || Date.now() < draggingUntil.current || Date.now() < manualPoseUntil.current;
      if (!blocked && windowPosition.current && windowSize.current && workAreas.current?.length) {
        try {
          const position = windowPosition.current;
          const size = windowSize.current;
          const areas = workAreas.current;
          const area = areas.reduce((best, candidate) => {
            const overlap = (bounds: typeof candidate) => Math.max(0, Math.min(position.x + size.width, bounds.x + bounds.width) - Math.max(position.x, bounds.x))
              * Math.max(0, Math.min(position.y + size.height, bounds.y + bounds.height) - Math.max(position.y, bounds.y));
            return overlap(candidate) > overlap(best) ? candidate : best;
          });
          const minX = area.x;
          const maxX = Math.max(minX, minX + area.width - size.width);
          if (phase === 'resting' && now >= phaseEndsAt) {
            phase = 'moving';
            targetX = chooseWalkTarget(minX, maxX);
            movementStartedAt = now;
            locomotionMotion = 'walk';
            displayedMovementMotion = 'walk';
            jumpPending = shouldJumpDuringTrip();
            jumpAt = jumpPending ? now + 2500 + Math.random() * 4000 : 0;
            jumpEndsAt = 0;
            setAutomaticPose('walk');
            setFlip(targetX < position.x);
          }
          if (phase === 'moving') {
            locomotionMotion = getLocomotionMotion(
              Math.abs(targetX - position.x),
              now - movementStartedAt,
              area.width * 0.3,
            );
            if (jumpPending && now >= jumpAt) {
              jumpPending = false;
              jumpEndsAt = now + 8 / 11 * 1000 / settings.speed;
              displayedMovementMotion = 'jump';
              setAutomaticPose('jump');
            } else if (jumpEndsAt > 0 && now >= jumpEndsAt) {
              jumpEndsAt = 0;
              displayedMovementMotion = locomotionMotion;
              setAutomaticPose(locomotionMotion);
            } else if (jumpEndsAt === 0 && displayedMovementMotion !== locomotionMotion) {
              displayedMovementMotion = locomotionMotion;
              setAutomaticPose(locomotionMotion);
            }
            const movementSpeed = settings.speed * (locomotionMotion === 'run' ? 1.5 : 1);
            const step = getWalkStep(position.x, targetX, minX, maxX, movementSpeed, dt);
            const remaining = step.remaining;
            if (Math.abs(remaining) < 3) chooseRest();
            else {
              setFlip(remaining < 0);
              const nextX = step.x;
              const nextY = Math.min(Math.max(position.y, area.y), area.y + area.height - size.height);
              const nextPosition = { x: Math.round(nextX), y: Math.round(nextY) };
              windowPosition.current = nextPosition;
              expectedAutoPosition.current = nextPosition;
              movingAutomatically.current = true;
              try {
                await petWindow.setPosition(new PhysicalPosition(Math.round(nextX), Math.round(nextY)));
              } finally {
                movingAutomatically.current = false;
              }
            }
          }
        } catch (error) { reportError('autonomous-movement', error); }
      }
      const delay = getMovementPollDelay(blocked, phase, phaseEndsAt, performance.now());
      timer = window.setTimeout(() => { void tick(); }, delay);
    };
    timer = window.setTimeout(() => { void tick(); }, 50);
    return () => { cancelled = true; clearTimeout(timer); movingAutomatically.current = false; };
  }, [paused, panel, menu, settings.speed, setAutomaticPose]);
  const resizeForPanel = async (open: boolean) => {
    setPanel(open); setMenu(null);
    try {
      await petWindow.setSize(new LogicalSize(open ? 320 : 280, open ? 456 : 290));
      await fitWindowToDisplay();
    } catch (error) { reportError('panel-resize', error, { open }); }
  };
  const onPointerDown = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, input, .settings-panel')) return;
    down.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerUp = () => { if (down.current && !down.current.moved) setManualPose('play_paws'); down.current = null; };
  const onPointerMove = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (!down.current || down.current.moved) return;
    if (Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) > 6) {
      down.current.moved = true; recordActivity();
      // Give the pet a quick jump as the user picks it up to drag it.
      setManualPose('jump');
      draggingUntil.current = Date.now() + 700;
      try { await petWindow.startDragging(); } catch (error) { reportError('window-drag', error); }
    }
  };
  const toggleAutostart = async () => {
    const next = !settings.login;
    try {
      if (next) await enableAutostart(); else await disableAutostart();
      localStorage.setItem(autostartMigrationKey, 'true');
      setLoginError(false);
      update('login', next);
    } catch (error) {
      reportError('autostart', error, { enabled: next });
      setLoginError(true);
    }
  };

  return <main className={`app ${panel ? 'panel-open' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={playManualRandom} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
    <div className="pet-stage" data-tauri-drag-region>
      <PetCanvas motion={motion} speed={settings.speed} size={settings.size} flip={flip} paused={paused || panel || Boolean(menu)} />
      <button className="tiny-control settings-toggle" title="Settings" onPointerDown={(e) => e.stopPropagation()} onClick={() => void resizeForPanel(!panel)}>⚙</button>
      <button className="tiny-control flip-toggle" title="Turn around" onPointerDown={(e) => e.stopPropagation()} onClick={() => setFlip((f) => !f)}>↔</button>
    </div>
    {panel && <section className="settings-panel" onPointerDown={(e) => e.stopPropagation()}>
      <header><div><span className="eyebrow">MEOWBIT / PREFERENCES</span><h1>Little cat settings</h1></div><button className="close" onClick={() => void resizeForPanel(false)} aria-label="Close">×</button></header>
      <label className="setting"><span>Character size <b>{Math.round(settings.size * 100)}%</b></span><input type="range" min="0.65" max="1.3" step="0.05" value={settings.size} onChange={(e) => update('size', Number(e.target.value))} /><small className="setting-hint">Drag the pet to move it around your screen.</small></label>
      <label className="setting"><span>Animation speed <b>{settings.speed.toFixed(1)}×</b></span><input type="range" min="0.6" max="1.7" step="0.1" value={settings.speed} onChange={(e) => update('speed', Number(e.target.value))} /></label>
      <label className="setting"><span>Random antics <b>{settings.behavior}/5</b></span><input type="range" min="1" max="5" step="1" value={settings.behavior} onChange={(e) => update('behavior', Number(e.target.value))} /></label>
      <label className="setting"><span>Sleep after <b>{settings.sleepAfter ? `${settings.sleepAfter} min` : 'Never'}</b></span><input type="range" min="0" max="60" step="5" value={settings.sleepAfter} onChange={(e) => update('sleepAfter', Number(e.target.value))} /></label>
      <div className="toggle-row"><span>Always on top</span><button className={`switch ${settings.alwaysOnTop ? 'on' : ''}`} onClick={() => update('alwaysOnTop', !settings.alwaysOnTop)} aria-label="Toggle always on top"><i /></button></div>
      <div className="toggle-row"><span>Open after restart</span><button className={`switch ${settings.login ? 'on' : ''}`} onClick={() => void toggleAutostart()} aria-label="Toggle open after restart"><i /></button></div>
      <footer className={loginError ? 'setting-error' : ''}><span className="status-dot" />{loginError ? 'Could not update launch at login.' : 'Your preferences are saved automatically.'}</footer>
    </section>}
    {menu && <>
      <div className="dismiss" onPointerDown={() => setMenu(null)} />
      <nav className="context-menu" style={{ left: Math.min(menu.x, window.innerWidth - 178), top: Math.min(menu.y, window.innerHeight - 230) }} onPointerDown={(e) => e.stopPropagation()}>
        <div className="menu-heading">A LITTLE SOMETHING</div>
        <button onClick={() => { playManualRandom(); setMenu(null); }}><span>✧</span> Play</button>
        <button onClick={() => { setManualPose('walk'); setMenu(null); }}><span>→</span> Walk</button>
        <button onClick={() => { setManualPose('run'); setMenu(null); }}><span>»</span> Run</button>
        <button onClick={() => { toggleManualSleep(); setMenu(null); }}><span>{motion === 'sleep' ? '☼' : '☾'}</span> {motion === 'sleep' ? 'Wake up' : 'Sleep'}</button>
        <button onClick={() => { setPaused((value) => !value); setMenu(null); }}><span>{paused ? '▶' : 'Ⅱ'}</span> {paused ? 'Resume' : 'Pause'}</button>
        <button onClick={() => { update('alwaysOnTop', !settings.alwaysOnTop); setMenu(null); }}><span>⌃</span> Always on top <small>{settings.alwaysOnTop ? 'On' : 'Off'}</small></button>
        <button onClick={() => void resizeForPanel(true)}><span>⚙</span> Settings</button>
        <div className="menu-rule" />
        <button className="quit" onClick={async () => { await savePosition(); await petWindow.close(); }}><span>↗</span> Quit Meowbit</button>
      </nav>
    </>}
    {!panel && !menu && <div className="hint">right-click for a little menu</div>}
  </main>;
}
