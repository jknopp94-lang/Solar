import { useRef, useState } from 'react';
import { exportData, importData, setSessions, updateSettings, useSettings } from '../storage';
import { fmtClock } from '../format';
import { Header } from './Header';

const PRESETS = [60, 90, 120, 180];

export function SettingsView() {
  const { restSeconds } = useSettings();
  const file = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const set = (s: number) => updateSettings({ restSeconds: Math.min(600, Math.max(15, s)) });

  const doExport = () => {
    const blob = new Blob([exportData()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `trainingsplan-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  const doImport = async (f: File) => {
    try {
      if (!confirm('Import ersetzt alle aktuellen Daten. Fortfahren?')) return;
      importData(await f.text());
      setMsg('Daten importiert.');
    } catch {
      setMsg('Datei konnte nicht gelesen werden.');
    }
  };

  return (
    <main className="page">
      <Header title="Einstellungen" backTo="" />

      <section className="card" aria-labelledby="rest-h">
        <h2 id="rest-h">Pausenzeit</h2>
        <div className="stepper">
          <button className="btn" onClick={() => set(restSeconds - 15)} aria-label="15 Sekunden weniger">−15 s</button>
          <output className="stepper-value">{fmtClock(restSeconds)}</output>
          <button className="btn" onClick={() => set(restSeconds + 15)} aria-label="15 Sekunden mehr">+15 s</button>
        </div>
        <div className="presets">
          {PRESETS.map((p) => (
            <button key={p} className={`btn small ${p === restSeconds ? 'primary' : ''}`} onClick={() => set(p)}>{p} s</button>
          ))}
        </div>
        <p className="muted small">Der Timer startet automatisch, sobald du einen Satz abhakst, und vibriert am Ende (wo das Gerät es unterstützt).</p>
      </section>

      <section className="card" aria-labelledby="data-h">
        <h2 id="data-h">Daten</h2>
        <p className="muted small">Alle Daten liegen nur auf diesem Gerät. Ein Backup schützt vor Verlust.</p>
        <div className="stack">
          <button className="btn block" onClick={doExport}>Backup exportieren (JSON)</button>
          <button className="btn block" onClick={() => file.current?.click()}>Backup importieren</button>
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          <button className="btn block danger" onClick={() => confirm('Wirklich alle Einheiten löschen?') && (setSessions([]), setMsg('Alle Einheiten gelöscht.'))}>
            Alle Einheiten löschen
          </button>
        </div>
        {msg && <p className="small" role="status">{msg}</p>}
      </section>
    </main>
  );
}
