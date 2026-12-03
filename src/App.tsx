import { useCallback, useEffect, useRef, useState } from 'react';
import { getCurrentWindow, LogicalSize, PhysicalPosition } from '@tauri-apps/api/window';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';

type Motion = 'idle' | 'walk' | 'run' | 'sit' | 'sleep' | 'jump' | 'play_paws' | 'stretch';
type Settings = { size: number; speed: number; alwaysOnTop: boolean; behavior: number; sleepAfter: number; login: boolean };
type Menu = { x: number; y: number } | null;
const defaults: Settings = { size: 1, speed: 1, alwaysOnTop: true, behavior: 3, sleepAfter: 20, login: false };
const loops: Record<Motion, boolean> = { idle: true, walk: true, run: true, sit: false, sleep: true, jump: false, play_paws: false, stretch: false };
const frames: Record<Motion, number> = { idle: 6, walk: 8, run: 8, sit: 8, sleep: 8, jump: 8, play_paws: 8, stretch: 8 };
const fps: Record<Motion, number> = { idle: 4, walk: 10, run: 13, sit: 5, sleep: 4, jump: 11, play_paws: 10, stretch: 7 };
const petWindow = getCurrentWindow();

function PetCanvas({ motion, speed, size, flip }: { motion: Motion; speed: number; size: number; flip: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sprites = useRef<Partial<Record<Motion, HTMLCanvasElement[]>>>({});
  const motionRef = useRef(motion);
  const started = useRef(performance.now());
  motionRef.current = motion;

  useEffect(() => {
    let live = true;
    const names: Motion[] = ['idle', 'walk', 'run', 'sit', 'sleep', 'jump', 'play_paws', 'stretch'];
    const load = async () => {
      for (const name of names) {
        const img = new Image();
        img.src = `/assets/animations/${name === 'idle' ? 'idle_blink' : name}.png`;
        await new Promise<void>((resolve) => { img.onload = () => resolve(); img.onerror = () => resolve(); });
        if (!live || !img.naturalWidth) continue;
        const count = frames[name], cellW = img.naturalWidth / count;
        const strip = document.createElement('canvas'); strip.width = img.naturalWidth; strip.height = img.naturalHeight;
        const ctx = strip.getContext('2d', { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, strip.width, strip.height), { data, width, height } = pixels;
        // Flood only edge-connected, near-neutral light pixels. The character is outlined,
        // so enclosed ivory fur stays intact even when it resembles the baked checkerboard.
        const seen = new Uint8Array(width * height), queue = new Int32Array(width * height); let head = 0, tail = 0;
        const background = (i: number) => data[i] > 218 && data[i + 1] > 218 && data[i + 2] > 218 && Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) < 17;
        const add = (x: number, y: number) => { const p = y * width + x, i = p * 4; if (!seen[p] && background(i)) { seen[p] = 1; queue[tail++] = p; } };
        for (let x = 0; x < width; x++) { add(x, 0); add(x, height - 1); }
        for (let y = 1; y < height - 1; y++) { add(0, y); add(width - 1, y); }
        while (head < tail) { const p = queue[head++], x = p % width, y = (p / width) | 0; data[p * 4 + 3] = 0; if (x) add(x - 1, y); if (x + 1 < width) add(x + 1, y); if (y) add(x, y - 1); if (y + 1 < height) add(x, y + 1); }
        ctx.putImageData(pixels, 0, 0);
        const prepared: HTMLCanvasElement[] = [];
        for (let frame = 0; frame < count; frame++) {
          const left = Math.floor(frame * cellW), right = Math.floor((frame + 1) * cellW);
          let minX = right, minY = height, maxX = left, maxY = 0;
          for (let y = 0; y < height; y++) for (let x = left; x < right; x++) if (data[(y * width + x) * 4 + 3] > 24) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
          const canvas = document.createElement('canvas'); canvas.width = 200; canvas.height = 200;
          if (minX <= maxX) {
            const pad = 8, w = maxX - minX + 1, h = maxY - minY + 1, scale = Math.min((200 - pad * 2) / w, (200 - pad * 2) / h);
            const c = canvas.getContext('2d')!; c.imageSmoothingEnabled = true;
            c.drawImage(strip, minX, minY, w, h, (200 - w * scale) / 2, (200 - h * scale) / 2, w * scale, h * scale);
          }
          prepared.push(canvas);
        }
        sprites.current[name] = prepared;
      }
    };
    void load(); return () => { live = false; };
  }, []);

  useEffect(() => { started.current = performance.now(); }, [motion]);
  useEffect(() => {
    const canvas = canvasRef.current; if (!canvas) return;
    const ctx = canvas.getContext('2d')!; let timer = 0, previousFrame = -1, previousMotion: Motion | null = null;
    const draw = (now: number) => {
      const current = motionRef.current, sequence = sprites.current[current] ?? sprites.current.idle;
      if (sequence?.length) {
        let index = Math.floor(((now - started.current) / 1000) * fps[current] * speed);
        index = loops[current] ? index % sequence.length : Math.min(index, sequence.length - 1);
        if (index !== previousFrame || current !== previousMotion) {
          ctx.clearRect(0, 0, 240, 240); ctx.save(); ctx.translate(120, 0); ctx.scale(flip ? -1 : 1, 1); ctx.drawImage(sequence[index], -120, 0, 240, 240); ctx.restore(); previousFrame = index; previousMotion = current;
        }
      }
      timer = window.setTimeout(() => requestAnimationFrame(draw), 50);
    };
    timer = window.setTimeout(() => requestAnimationFrame(draw), 0); return () => clearTimeout(timer);
  }, [speed, flip]);

  return <canvas ref={canvasRef} className="pet-canvas" width="240" height="240" style={{ width: `${220 * size}px`, height: `${220 * size}px` }} />;
}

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
      <PetCanvas motion={motion} speed={settings.speed} size={settings.size} flip={flip} />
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
