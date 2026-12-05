import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import { defaultSettings, parseSettings, type Settings } from './settings';
import { reportError } from './errorReporting';

const windowHandle = getCurrentWindow();
const migrationKey = 'mewbit-autostart-initialized';

function readSettings(): Settings {
  try { return parseSettings(localStorage.getItem('mewbit-settings')); }
  catch { return defaultSettings; }
}

export default function Preferences() {
  const [settings, setSettings] = useState(readSettings);
  const [loginError, setLoginError] = useState(false);

  useEffect(() => {
    const sync = () => setSettings(readSettings());
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        let enabled = await isAutostartEnabled();
        const migrated = localStorage.getItem(migrationKey) === 'true';
        if (!enabled && (!migrated || settings.login)) { await enableAutostart(); enabled = true; }
        localStorage.setItem(migrationKey, 'true');
        if (!cancelled) save('login', enabled);
      } catch (error) { reportError('autostart-initialization', error); if (!cancelled) setLoginError(true); }
    })();
    return () => { cancelled = true; };
  // Run migration once when the preferences window mounts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const save = (key: keyof Settings, value: number | boolean) => {
    const next = { ...readSettings(), [key]: value };
    try { localStorage.setItem('mewbit-settings', JSON.stringify(next)); setSettings(next); }
    catch (error) { reportError('settings-storage', error); }
  };
  const toggleAutostart = async () => {
    const next = !settings.login;
    try {
      if (next) await enableAutostart(); else await disableAutostart();
      localStorage.setItem(migrationKey, 'true'); setLoginError(false); save('login', next);
    } catch (error) { reportError('autostart', error, { enabled: next }); setLoginError(true); }
  };

  return <main className="settings-page">
    <header><div><span className="eyebrow">MEOWBIT / PREFERENCES</span><h1>Little cat settings</h1><p>Adjust the animation while your cat stays out of the way.</p></div>
      <button className="close" onClick={() => void windowHandle.hide()} aria-label="Close settings">×</button></header>
    <label className="setting"><span>Character size <b>{Math.round(settings.size * 100)}%</b></span><input type="range" min="0.65" max="1.3" step="0.05" value={settings.size} onChange={(e) => save('size', Number(e.target.value))} /></label>
    <label className="setting"><span>Animation speed <b>{settings.speed.toFixed(1)}×</b></span><input type="range" min="0.6" max="1.7" step="0.1" value={settings.speed} onChange={(e) => save('speed', Number(e.target.value))} /></label>
    <label className="setting"><span>Random antics <b>{settings.behavior}/5</b></span><input type="range" min="1" max="5" step="1" value={settings.behavior} onChange={(e) => save('behavior', Number(e.target.value))} /></label>
    <label className="setting"><span>Sleep after <b>{settings.sleepAfter ? `${settings.sleepAfter} min` : 'Never'}</b></span><input type="range" min="0" max="60" step="5" value={settings.sleepAfter} onChange={(e) => save('sleepAfter', Number(e.target.value))} /></label>
    <div className="toggle-row"><span>Always on top</span><button className={`switch ${settings.alwaysOnTop ? 'on' : ''}`} onClick={() => save('alwaysOnTop', !settings.alwaysOnTop)} aria-label="Toggle always on top"><i /></button></div>
    <div className="toggle-row"><span>Open after restart</span><button className={`switch ${settings.login ? 'on' : ''}`} onClick={() => void toggleAutostart()} aria-label="Toggle open after restart"><i /></button></div>
    <footer className={loginError ? 'setting-error' : ''}><span className="status-dot" />{loginError ? 'Could not update launch at login.' : 'Your preferences are saved automatically. Use the Meowbit menu bar icon to return here.'}</footer>
  </main>;
}
