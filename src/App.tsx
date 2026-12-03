import { useCallback, useEffect, useRef, useState } from 'react';
import { availableMonitors, getCurrentWindow, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import PetCanvas from './PetCanvas';
import usePetAnimation from './usePetAnimation';
import { clampPositionToDisplays, defaultSettings, parsePosition, parseSettings, type Settings } from './settings';

type Menu = { x: number; y: number } | null;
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
  } catch { /* web preview or monitor API unavailable */ }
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
  const { motion, setPose, recordActivity, playRandom, toggleSleep } = usePetAnimation({
    behavior: settings.behavior,
    sleepAfter: settings.sleepAfter,
    speed: settings.speed,
    paused: paused || panel || Boolean(menu),
  });

  const savePosition = useCallback(async () => {
    await fitWindowToDisplay();
  }, []);
  const update = (key: keyof Settings, value: number | boolean) => setSettings((s) => ({ ...s, [key]: value }));

  useEffect(() => {
    try { localStorage.setItem('mewbit-settings', JSON.stringify(settings)); } catch { /* storage unavailable */ }
    void petWindow.setAlwaysOnTop(settings.alwaysOnTop).catch(() => {});
  }, [settings]);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    let boundaryTimer = 0;
    let cancelled = false;
    (async () => {
      try {
        const position = loadPosition();
        await fitWindowToDisplay(position ?? undefined);
        const stopListening = await petWindow.onMoved(({ payload }) => {
          window.clearTimeout(boundaryTimer);
          boundaryTimer = window.setTimeout(() => { void fitWindowToDisplay(payload); }, 120);
        });
        if (cancelled) stopListening(); else unlisten = stopListening;
        const enabled = await isAutostartEnabled();
        if (!cancelled) setSettings((s) => ({ ...s, login: enabled }));
      } catch { /* browser preview */ }
    })();
    return () => { cancelled = true; window.clearTimeout(boundaryTimer); unlisten?.(); };
  }, [savePosition]);
  const resizeForPanel = async (open: boolean) => {
    setPanel(open); setMenu(null);
    try {
      await petWindow.setSize(new LogicalSize(open ? 320 : 280, open ? 456 : 290));
      await fitWindowToDisplay();
    } catch { /* browser preview */ }
  };
  const onPointerDown = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, input, .settings-panel')) return;
    down.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerUp = () => { if (down.current && !down.current.moved) setPose('play_paws'); down.current = null; };
  const onPointerMove = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (!down.current || down.current.moved) return;
    if (Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) > 6) {
      down.current.moved = true; recordActivity();
      try { await petWindow.startDragging(); } catch { /* browser preview */ }
    }
  };
  const toggleAutostart = async () => {
    const next = !settings.login;
    try {
      if (next) await enableAutostart(); else await disableAutostart();
      setLoginError(false);
      update('login', next);
    } catch {
      setLoginError(true);
    }
  };

  return <main className={`app ${panel ? 'panel-open' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={() => playRandom()} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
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
      <div className="toggle-row"><span>Launch at login</span><button className={`switch ${settings.login ? 'on' : ''}`} onClick={() => void toggleAutostart()} aria-label="Toggle launch at login"><i /></button></div>
      <footer className={loginError ? 'setting-error' : ''}><span className="status-dot" />{loginError ? 'Could not update launch at login.' : 'Your preferences are saved automatically.'}</footer>
    </section>}
    {menu && <>
      <div className="dismiss" onPointerDown={() => setMenu(null)} />
      <nav className="context-menu" style={{ left: Math.min(menu.x, window.innerWidth - 178), top: Math.min(menu.y, window.innerHeight - 230) }} onPointerDown={(e) => e.stopPropagation()}>
        <div className="menu-heading">A LITTLE SOMETHING</div>
        <button onClick={() => { playRandom(); setMenu(null); }}><span>✧</span> Play</button>
        <button onClick={() => { setPose('walk'); setMenu(null); }}><span>→</span> Walk</button>
        <button onClick={() => { setPose('run'); setMenu(null); }}><span>»</span> Run</button>
        <button onClick={() => { toggleSleep(); setMenu(null); }}><span>{motion === 'sleep' ? '☼' : '☾'}</span> {motion === 'sleep' ? 'Wake up' : 'Sleep'}</button>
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
