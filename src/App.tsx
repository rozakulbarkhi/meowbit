import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import PetCanvas, { type Motion } from './PetCanvas';

type Settings = { size: number; speed: number; alwaysOnTop: boolean; behavior: number; sleepAfter: number; login: boolean };
type Menu = { x: number; y: number } | null;
const defaults: Settings = { size: 1, speed: 1, alwaysOnTop: true, behavior: 3, sleepAfter: 20, login: false };
const loops: Record<Motion, boolean> = { idle: true, walk: true, run: true, sit: false, sleep: true, jump: false, play_paws: false, stretch: false };
const frames: Record<Motion, number> = { idle: 6, walk: 8, run: 8, sit: 8, sleep: 8, jump: 8, play_paws: 8, stretch: 8 };
const fps: Record<Motion, number> = { idle: 4, walk: 10, run: 13, sit: 5, sleep: 4, jump: 11, play_paws: 10, stretch: 7 };
const petWindow = getCurrentWindow();

export default function App() {
  const [settings, setSettings] = useState<Settings>(() => ({ ...defaults, ...JSON.parse(localStorage.getItem('mewbit-settings') || '{}') }));
  const [motion, setMotion] = useState<Motion>('idle');
  const [menu, setMenu] = useState<Menu>(null);
  const [panel, setPanel] = useState(false);
  const [flip, setFlip] = useState(false);
  const lastActivity = useRef(Date.now()), down = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const motionRef = useRef(motion); motionRef.current = motion;

  const savePosition = useCallback(async () => {
    try { const p = await petWindow.outerPosition(); localStorage.setItem('mewbit-position', JSON.stringify({ x: p.x, y: p.y })); } catch { /* web preview */ }
  }, []);
  const setPose = useCallback((next: Motion) => { lastActivity.current = Date.now(); setMotion(next); }, []);
  const update = (key: keyof Settings, value: number | boolean) => setSettings((s) => ({ ...s, [key]: value }));

  useEffect(() => { localStorage.setItem('mewbit-settings', JSON.stringify(settings)); void petWindow.setAlwaysOnTop(settings.alwaysOnTop).catch(() => {}); }, [settings]);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    (async () => {
      try {
        const position = JSON.parse(localStorage.getItem('mewbit-position') || 'null');
        if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) await petWindow.setPosition(new PhysicalPosition(position.x, position.y));
        unlisten = await petWindow.onMoved(() => { void savePosition(); });
        const enabled = await isAutostartEnabled();
        setSettings((s) => ({ ...s, login: enabled }));
      } catch { /* browser preview */ }
    })();
    return () => { unlisten?.(); };
  }, [savePosition]);
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (panel || menu) return;
      const elapsed = Date.now() - lastActivity.current;
      if (settings.sleepAfter > 0 && elapsed >= settings.sleepAfter * 60_000 && motionRef.current !== 'sleep') setMotion('sleep');
      else if (motionRef.current === 'idle' && Math.random() < 0.025 * settings.behavior / 3) {
        const choices: Motion[] = ['stretch', 'play_paws', 'jump']; const choice = choices[Math.floor(Math.random() * choices.length)];
        setMotion(choice);
      }
    }, 4000);
    return () => clearInterval(timer);
  }, [settings, panel, menu]);
  useEffect(() => {
    if (motion === 'sit' || (loops[motion] && motion !== 'walk' && motion !== 'run')) return;
    const duration = motion === 'walk' || motion === 'run' ? 2600 : frames[motion] / (fps[motion] * settings.speed) * 1000;
    const timer = window.setTimeout(() => setMotion('idle'), duration);
    return () => clearTimeout(timer);
  }, [motion, settings.speed]);

  const resizeForPanel = async (open: boolean) => {
    setPanel(open); setMenu(null);
    try { await petWindow.setSize(new LogicalSize(open ? 320 : 280, open ? 456 : 290)); } catch { /* browser preview */ }
  };
  const playRandom = () => { const choices: Motion[] = ['jump', 'play_paws', 'stretch', 'sit', 'walk', 'run']; setPose(choices[Math.floor(Math.random() * choices.length)]); };
  const wake = () => setPose(motion === 'sleep' ? 'idle' : 'sleep');
  const onPointerDown = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || (event.target as HTMLElement).closest('button, input, .settings-panel')) return;
    down.current = { x: event.clientX, y: event.clientY, moved: false };
  };
  const onPointerUp = () => { if (down.current && !down.current.moved) setPose('play_paws'); down.current = null; };
  const onPointerMove = async (event: React.PointerEvent<HTMLDivElement>) => {
    if (!down.current || down.current.moved) return;
    if (Math.hypot(event.clientX - down.current.x, event.clientY - down.current.y) > 6) {
      down.current.moved = true; lastActivity.current = Date.now();
      try { await petWindow.startDragging(); } catch { /* browser preview */ }
    }
  };
  const toggleAutostart = async () => {
    const next = !settings.login; try { if (next) await enableAutostart(); else await disableAutostart(); } catch { /* browser preview */ }
    update('login', next);
  };

  return <main className={`app ${panel ? 'panel-open' : ''}`} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onDoubleClick={() => playRandom()} onContextMenu={(e) => { e.preventDefault(); setMenu({ x: e.clientX, y: e.clientY }); }}>
    <div className="pet-stage" data-tauri-drag-region>
      <PetCanvas motion={motion} speed={settings.speed} size={settings.size} flip={flip} frames={frames} fps={fps} loops={loops} />
      <button className="tiny-control settings-toggle" title="Settings" onPointerDown={(e) => e.stopPropagation()} onClick={() => void resizeForPanel(!panel)}>⚙</button>
      <button className="tiny-control flip-toggle" title="Turn around" onPointerDown={(e) => e.stopPropagation()} onClick={() => setFlip((f) => !f)}>↔</button>
    </div>
    {panel && <section className="settings-panel" onPointerDown={(e) => e.stopPropagation()}>
      <header><div><span className="eyebrow">MEWBIT / PREFERENCES</span><h1>Little cat settings</h1></div><button className="close" onClick={() => void resizeForPanel(false)} aria-label="Close">×</button></header>
      <label className="setting"><span>Character size <b>{Math.round(settings.size * 100)}%</b></span><input type="range" min="0.65" max="1.3" step="0.05" value={settings.size} onChange={(e) => update('size', Number(e.target.value))} /></label>
      <label className="setting"><span>Animation speed <b>{settings.speed.toFixed(1)}×</b></span><input type="range" min="0.6" max="1.7" step="0.1" value={settings.speed} onChange={(e) => update('speed', Number(e.target.value))} /></label>
      <label className="setting"><span>Random antics <b>{settings.behavior}/5</b></span><input type="range" min="1" max="5" step="1" value={settings.behavior} onChange={(e) => update('behavior', Number(e.target.value))} /></label>
      <label className="setting"><span>Sleep after <b>{settings.sleepAfter ? `${settings.sleepAfter} min` : 'Never'}</b></span><input type="range" min="0" max="60" step="5" value={settings.sleepAfter} onChange={(e) => update('sleepAfter', Number(e.target.value))} /></label>
      <div className="toggle-row"><span>Always on top</span><button className={`switch ${settings.alwaysOnTop ? 'on' : ''}`} onClick={() => update('alwaysOnTop', !settings.alwaysOnTop)} aria-label="Toggle always on top"><i /></button></div>
      <div className="toggle-row"><span>Launch at login</span><button className={`switch ${settings.login ? 'on' : ''}`} onClick={() => void toggleAutostart()} aria-label="Toggle launch at login"><i /></button></div>
      <footer><span className="status-dot" /> Your tiny companion is right at home.</footer>
    </section>}
    {menu && <>
      <div className="dismiss" onPointerDown={() => setMenu(null)} />
      <nav className="context-menu" style={{ left: Math.min(menu.x, window.innerWidth - 178), top: Math.min(menu.y, window.innerHeight - 230) }} onPointerDown={(e) => e.stopPropagation()}>
        <div className="menu-heading">A LITTLE SOMETHING</div>
        <button onClick={() => { playRandom(); setMenu(null); }}><span>✧</span> Play</button>
        <button onClick={() => { wake(); setMenu(null); }}><span>{motion === 'sleep' ? '☼' : '☾'}</span> {motion === 'sleep' ? 'Wake up' : 'Sleep'}</button>
        <button onClick={() => { update('alwaysOnTop', !settings.alwaysOnTop); setMenu(null); }}><span>⌃</span> Always on top <small>{settings.alwaysOnTop ? 'On' : 'Off'}</small></button>
        <button onClick={() => void resizeForPanel(true)}><span>⚙</span> Settings</button>
        <div className="menu-rule" />
        <button className="quit" onClick={() => void petWindow.close()}><span>↗</span> Quit Mewbit</button>
      </nav>
    </>}
    {!panel && !menu && <div className="hint">right-click for a little menu</div>}
  </main>;
}
