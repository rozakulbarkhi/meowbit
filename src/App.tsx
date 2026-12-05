import { useEffect, useRef, useState } from 'react';
import { availableMonitors, getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window';
import PetCanvas from './PetCanvas';
import usePetAnimation from './usePetAnimation';
import { chooseWalkTarget, getLocomotionMotion, getWalkStep, shouldJumpDuringTrip } from './autonomousMovement';
import { getMovementPollDelay } from './movementTiming';
import { clampPositionToDisplays, defaultSettings, parsePosition, parseSettings, type Settings } from './settings';
import { reportError } from './errorReporting';
import Preferences from './Preferences';

const petWindow = getCurrentWindow();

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

export default function App() {
  if (petWindow.label === 'settings') return <Preferences />;
  return <Pet />;
}

function Pet() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [flip, setFlip] = useState(false);
  const movingAutomatically = useRef(false);
  const expectedAutoPosition = useRef<{ x: number; y: number } | null>(null);
  const windowPosition = useRef<{ x: number; y: number } | null>(null);
  const windowSize = useRef<{ width: number; height: number } | null>(null);
  const workAreas = useRef<Array<{ x: number; y: number; width: number; height: number }> | null>(null);
  const { motion, setAutomaticPose } = usePetAnimation({
    behavior: settings.behavior, sleepAfter: settings.sleepAfter, speed: settings.speed, paused: false,
  });

  useEffect(() => {
    const syncSettings = () => setSettings(loadSettings());
    window.addEventListener('storage', syncSettings);
    return () => window.removeEventListener('storage', syncSettings);
  }, []);
  useEffect(() => {
    try { localStorage.setItem('mewbit-settings', JSON.stringify(settings)); }
    catch (error) { reportError('settings-storage', error); }
    void petWindow.setAlwaysOnTop(settings.alwaysOnTop).catch((error) => reportError('window-always-on-top', error));
  }, [settings]);
  useEffect(() => {
    let cancelled = false;
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const position = parsePosition(localStorage.getItem('mewbit-position'));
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
          const expected = expectedAutoPosition.current;
          const isAutoMove = movingAutomatically.current || (expected && Math.abs(payload.x - expected.x) <= 2 && Math.abs(payload.y - expected.y) <= 2);
          if (isAutoMove) expectedAutoPosition.current = null;
          else window.setTimeout(() => { void fitWindowToDisplay(payload); }, 120);
        });
        if (cancelled) stopListening(); else unlisten = stopListening;
      } catch (error) { reportError('native-initialization', error); }
    })();
    return () => { cancelled = true; unlisten?.(); };
  }, []);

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
      setAutomaticPose(['idle', 'idle', 'sit', 'sleep'][Math.floor(Math.random() * 4)] as 'idle' | 'sit' | 'sleep');
      phase = 'resting';
      phaseEndsAt = performance.now() + 1800 + Math.random() * 5200;
    };
    const tick = async () => {
      if (cancelled) return;
      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      if (windowPosition.current && windowSize.current && workAreas.current?.length) {
        try {
          const position = windowPosition.current;
          const size = windowSize.current;
          const area = workAreas.current.reduce((best, candidate) => {
            const overlap = (bounds: typeof candidate) => Math.max(0, Math.min(position.x + size.width, bounds.x + bounds.width) - Math.max(position.x, bounds.x))
              * Math.max(0, Math.min(position.y + size.height, bounds.y + bounds.height) - Math.max(position.y, bounds.y));
            return overlap(candidate) > overlap(best) ? candidate : best;
          });
          const minX = area.x;
          const maxX = Math.max(minX, minX + area.width - size.width);
          if (phase === 'resting' && now >= phaseEndsAt) {
            phase = 'moving'; targetX = chooseWalkTarget(minX, maxX); movementStartedAt = now;
            locomotionMotion = 'walk'; displayedMovementMotion = 'walk'; jumpPending = shouldJumpDuringTrip();
            jumpAt = jumpPending ? now + 2500 + Math.random() * 4000 : 0; jumpEndsAt = 0;
            setAutomaticPose('walk'); setFlip(targetX < position.x);
          }
          if (phase === 'moving') {
            locomotionMotion = getLocomotionMotion(Math.abs(targetX - position.x), now - movementStartedAt, area.width * 0.3);
            if (jumpPending && now >= jumpAt) {
              jumpPending = false; jumpEndsAt = now + 8 / 11 * 1000 / settings.speed;
              displayedMovementMotion = 'jump'; setAutomaticPose('jump');
            } else if (jumpEndsAt > 0 && now >= jumpEndsAt) {
              jumpEndsAt = 0; displayedMovementMotion = locomotionMotion; setAutomaticPose(locomotionMotion);
            } else if (jumpEndsAt === 0 && displayedMovementMotion !== locomotionMotion) {
              displayedMovementMotion = locomotionMotion; setAutomaticPose(locomotionMotion);
            }
            const step = getWalkStep(position.x, targetX, minX, maxX, settings.speed * (locomotionMotion === 'run' ? 1.5 : 1), dt);
            if (Math.abs(step.remaining) < 3) chooseRest();
            else {
              setFlip(step.remaining < 0);
              const nextPosition = { x: Math.round(step.x), y: Math.round(Math.min(Math.max(position.y, area.y), area.y + area.height - size.height)) };
              windowPosition.current = nextPosition; expectedAutoPosition.current = nextPosition; movingAutomatically.current = true;
              try { await petWindow.setPosition(new PhysicalPosition(nextPosition.x, nextPosition.y)); }
              finally { movingAutomatically.current = false; }
            }
          }
        } catch (error) { reportError('autonomous-movement', error); }
      }
      timer = window.setTimeout(() => { void tick(); }, getMovementPollDelay(false, phase, phaseEndsAt, performance.now()));
    };
    timer = window.setTimeout(() => { void tick(); }, 50);
    return () => { cancelled = true; clearTimeout(timer); movingAutomatically.current = false; };
  }, [settings.speed, setAutomaticPose]);

  return <main className="app animation-only" aria-label="Meowbit animated desktop pet">
    <PetCanvas motion={motion} speed={settings.speed} size={settings.size} flip={flip} paused={false} />
  </main>;
}
