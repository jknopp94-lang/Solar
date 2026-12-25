'use client';

import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { MODULE_FORMATS, SPECIFIC_YIELD_DORTMUND } from '@/lib/catalog';
import { analyzePlane, compassCode, compassLabel, scalePlane, yieldFactor, type Building, type PlaneFrame } from '@/lib/roof3d/geometry';
import { layoutModules, type PlacedModule } from '@/lib/roof3d/layout';
import { applyTileMeasure, buildManual, DEFAULT_MANUAL, type ManualRoof, type ManualRoofType } from '@/lib/roof3d/manual';
import { expectedTiles, measureFromTiles, TILE_TYPES, type TileCount } from '@/lib/roof3d/tiles';
import type { ModuleFormat } from '@/lib/types';

const Scene3D = dynamic(() => import('./Scene3D'), { ssr: false, loading: () => <div className="scene3d scene-loading">3D-Ansicht wird geladen …</div> });

const AERIAL_HALF_SIZE = 40;
export const PLANNER_STORAGE_KEY = 'solar-dachplaner';

interface Place { label: string; lat: number; lon: number; e: number; n: number }
type FormatChoice = ModuleFormat | 'eigen';

const num = (n: number, d = 1) => n.toLocaleString('de-DE', { maximumFractionDigits: d, minimumFractionDigits: d });
const MAIN_PLANES = new Set(['s1', 'p1', 'w1', 'f1']);

function defaultTileCount(f: PlaneFrame): TileCount {
  const t = TILE_TYPES[0];
  const exp = expectedTiles(f.widthM, f.slopeLengthM, t.coverWidthCm, t.gaugeCm);
  return { tileId: t.id, coverWidthCm: t.coverWidthCm, gaugeCm: t.gaugeCm, ...exp };
}

export default function RoofPlanner() {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<Place[]>([]);
  const [place, setPlace] = useState<Place | null>(null);
  const [status, setStatus] = useState<string>('');
  const [lod2, setLod2] = useState<Building | null>(null);
  const [mode, setMode] = useState<'manuell' | 'lod2'>('manuell');
  const [manual, setManual] = useState<ManualRoof>(DEFAULT_MANUAL);
  const [planeScale, setPlaneScale] = useState<Record<string, { su: number; sv: number }>>({});
  const [selected, setSelected] = useState<string | null>(null);
  const [format, setFormat] = useState<FormatChoice>('standard');
  const [custom, setCustom] = useState({ h: 1.76, w: 1.13, wp: 450 });
  const [orientation, setOrientation] = useState<Record<string, 'hoch' | 'quer'>>({});
  const [margin, setMargin] = useState(0.3);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [disabled, setDisabled] = useState<Set<string>>(new Set());
  const [tiles, setTiles] = useState<Record<string, TileCount>>({});
  const [showGrid, setShowGrid] = useState(true);
  const [aerialOnRoof, setAerialOnRoof] = useState(true);
  const [aerialState, setAerialState] = useState<'aus' | 'laedt' | 'ok' | 'fehlt'>('aus');

  // Geteilte Planung: /dachplaner?modell=<Base64-JSON eines manuellen Dachmodells>
  useEffect(() => {
    const raw = new URLSearchParams(window.location.search).get('modell');
    if (!raw) return;
    try {
      const m = JSON.parse(atob(raw.replace(/-/g, '+').replace(/_/g, '/'))) as Partial<ManualRoof>;
      setManual((cur) => ({ ...cur, ...m }));
      setMode('manuell');
    } catch {
      /* ungültiger Link – Standardmodell bleibt */
    }
  }, []);

  // Gebäude: LoD2 (ggf. per Ziegelmessung korrigiert) oder manuelles Modell
  const building: Building = useMemo(() => {
    if (mode === 'lod2' && lod2) {
      return { ...lod2, roofPlanes: lod2.roofPlanes.map((p) => (planeScale[p.id] ? scalePlane(p, planeScale[p.id].su, planeScale[p.id].sv) : p)) };
    }
    return buildManual(manual);
  }, [mode, lod2, manual, planeScale]);

  const frames = useMemo(() => Object.fromEntries(building.roofPlanes.map((p) => [p.id, analyzePlane(p)])), [building]);

  const mod = format === 'eigen' ? { heightM: custom.h, widthM: custom.w, wp: custom.wp, label: 'Eigenes Modul' } : MODULE_FORMATS[format];
  const isEnabled = (id: string) => enabled[id] ?? (frames[id] ? yieldFactor(frames[id].azimuthDeg, frames[id].pitchDeg) >= 0.7 : true);

  const modules = useMemo(() => {
    const out: Record<string, PlacedModule[]> = {};
    for (const p of building.roofPlanes) {
      if (!isEnabled(p.id)) continue;
      out[p.id] = layoutModules(frames[p.id].outline, {
        moduleHeightM: mod.heightM, moduleWidthM: mod.widthM, orientation: orientation[p.id] ?? 'hoch', marginM: margin, gapM: 0.02,
      });
    }
    return out;
  }, [building, frames, mod.heightM, mod.widthM, orientation, margin, enabled]); // eslint-disable-line react-hooks/exhaustive-deps

  // Manuell entfernte Module zurücksetzen, wenn sich das Raster ändert
  useEffect(() => setDisabled(new Set()), [mod.heightM, mod.widthM, orientation, margin, building]);

  const stats = useMemo(() => {
    const rows = building.roofPlanes.map((p) => {
      const f = frames[p.id];
      const count = (modules[p.id] ?? []).filter((m) => !disabled.has(`${p.id}|${m.key}`)).length;
      const kWp = (count * mod.wp) / 1000;
      const yf = yieldFactor(f.azimuthDeg, f.pitchDeg);
      return { id: p.id, name: p.name, f, count, kWp, yf, kwh: kWp * SPECIFIC_YIELD_DORTMUND * yf };
    });
    const count = rows.reduce((s, r) => s + r.count, 0);
    const kWp = rows.reduce((s, r) => s + r.kWp, 0);
    const kwh = rows.reduce((s, r) => s + r.kwh, 0);
    return { rows, count, kWp, kwh };
  }, [building, frames, modules, disabled, mod.wp]);

  const aerial = place && aerialState === 'ok' ? { url: `/api/geo/luftbild?e=${place.e.toFixed(1)}&n=${place.n.toFixed(1)}&s=${AERIAL_HALF_SIZE}`, halfSizeM: AERIAL_HALF_SIZE } : null;

  // Luftbild erst verwenden, wenn es wirklich geladen ist (sonst neutrale Fläche)
  useEffect(() => {
    if (!place) return;
    setAerialState('laedt');
    const img = new Image();
    img.onload = () => setAerialState('ok');
    img.onerror = () => setAerialState('fehlt');
    img.src = `/api/geo/luftbild?e=${place.e.toFixed(1)}&n=${place.n.toFixed(1)}&s=${AERIAL_HALF_SIZE}`;
  }, [place]);

  async function search() {
    if (query.trim().length < 3) return;
    setSearching(true);
    setResults([]);
    setStatus('');
    try {
      const res = await fetch(`/api/geo/suche?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      if (!res.ok) setStatus(data.error ?? 'Adresssuche fehlgeschlagen.');
      else if (!data.results.length) setStatus('Keine Adresse gefunden.');
      else if (data.results.length === 1) void choose(data.results[0]);
      else setResults(data.results);
    } catch {
      setStatus('Adresssuche nicht erreichbar.');
    } finally {
      setSearching(false);
    }
  }

  async function choose(p: Place) {
    setResults([]);
    setPlace(p);
    setSelected(null);
    setPlaneScale({});
    setTiles({});
    setEnabled({});
    setStatus('Gebäudemodell wird geladen …');
    try {
      const res = await fetch(`/api/geo/gebaeude?e=${p.e.toFixed(2)}&n=${p.n.toFixed(2)}`);
      const data = await res.json();
      if (res.ok && data.building?.roofPlanes?.length) {
        setLod2(data.building);
        setMode('lod2');
        setStatus(`3D-Gebäudemodell geladen (${data.building.roofPlanes.length} Dachflächen, Quelle: ${data.source ?? 'Geobasis NRW'}).`);
      } else {
        setLod2(null);
        setMode('manuell');
        setManual((m) => ({ ...m, offsetX: 0, offsetY: 0 }));
        setStatus(`${data.error ?? 'Für diese Adresse gibt es kein 3D-Gebäudemodell.'} Bitte das Dach unten manuell nachbauen und auf dem Luftbild ausrichten.`);
      }
    } catch {
      setLod2(null);
      setMode('manuell');
      setStatus('Gebäudemodell nicht erreichbar. Bitte das Dach manuell nachbauen.');
    }
  }

  function toggleModule(planeId: string, key: string) {
    setDisabled((s) => {
      const n = new Set(s);
      const k = `${planeId}|${key}`;
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });
  }

  const sel = selected && frames[selected] ? frames[selected] : null;
  const selPlane = selected ? building.roofPlanes.find((p) => p.id === selected) : null;
  const tc = selected && sel ? tiles[selected] ?? defaultTileCount(sel) : null;
  const measured = tc ? measureFromTiles(tc) : null;
  const setTc = (patch: Partial<TileCount>) => selected && sel && setTiles((t) => ({ ...t, [selected]: { ...(t[selected] ?? defaultTileCount(sel)), ...patch } }));
  const tileType = tc ? TILE_TYPES.find((t) => t.id === tc.tileId) : null;
  const canApplyManual = mode === 'manuell' && selected && MAIN_PLANES.has(selected) && manual.type !== 'flachdach';

  function applyMeasure() {
    if (!selected || !sel || !measured) return;
    if (mode === 'manuell') {
      setManual((m) => applyTileMeasure(m, measured.widthM, measured.slopeLengthM));
    } else {
      // Bisherige Korrektur einbeziehen: Ziel / ungekorrigiertes Modellmaß
      const prev = planeScale[selected] ?? { su: 1, sv: 1 };
      setPlaneScale((s) => ({ ...s, [selected]: { su: (measured.widthM / sel.widthM) * prev.su, sv: (measured.slopeLengthM / sel.slopeLengthM) * prev.sv } }));
    }
  }

  function takeOver() {
    const used = stats.rows.filter((r) => r.count > 0).sort((a, b) => b.count - a.count).slice(0, 4);
    const main = used[0] ?? stats.rows[0];
    const shape = mode === 'manuell' ? manual.type : building.roofPlanes.length === 1 ? (main.f.pitchDeg < 5 ? 'flachdach' : 'pultdach') : building.roofPlanes.length >= 4 ? 'walmdach' : 'satteldach';
    const payload = {
      roofShape: shape,
      pitch: Math.round(main.f.pitchDeg),
      faces: used.map((r) => ({ width: Math.round(r.f.widthM * 10) / 10, length: Math.round(r.f.slopeLengthM * 10) / 10, orientation: compassCode(r.f.azimuthDeg) })),
      planned: { modules: stats.count, kWp: Math.round(stats.kWp * 10) / 10, module: mod.label, address: place?.label ?? '' },
    };
    try {
      sessionStorage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      /* Speicher nicht verfügbar – Fragebogen startet dann normal */
    }
    router.push('/?planer=1');
  }

  const setM = (patch: Partial<ManualRoof>) => setManual((m) => ({ ...m, ...patch }));

  return (
    <div className="planner">
      <div className="planner-view">
        <Scene3D
          building={building}
          modules={modules}
          disabled={disabled}
          selectedPlane={selected}
          tileGrid={showGrid && selected && tc ? { planeId: selected, coverWidthCm: tc.coverWidthCm, gaugeCm: tc.gaugeCm } : null}
          aerial={aerial}
          aerialOnRoof={aerialOnRoof}
          onSelectPlane={setSelected}
          onToggleModule={toggleModule}
        />
        <div className="planner-hud">
          <b>{stats.count}</b> Module · <b>{num(stats.kWp)}</b> kWp · ca. <b>{Math.round(stats.kwh).toLocaleString('de-DE')}</b> kWh/Jahr
        </div>
        <p className="planner-hint small muted">Ziehen = drehen · Rad/zwei Finger = zoomen · Dachfläche antippen = auswählen · Modul antippen = entfernen/hinzufügen</p>
      </div>

      <aside className="planner-side">
        <section className="card">
          <h2>1. Adresse</h2>
          <form
            className="inline-form"
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
          >
            <input type="text" placeholder="Straße Hausnr., PLZ Ort" value={query} onChange={(e) => setQuery(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
            <button className="btn small" disabled={searching}>{searching ? 'Suche …' : 'Suchen'}</button>
          </form>
          {results.length > 0 && (
            <ul className="result-list">
              {results.map((r) => (
                <li key={`${r.lat},${r.lon}`}><button type="button" className="linklike" onClick={() => void choose(r)}>{r.label}</button></li>
              ))}
            </ul>
          )}
          {place && <p className="small" style={{ marginTop: 8 }}><b>{place.label}</b></p>}
          {status && <p className="small muted">{status}</p>}
          {aerialState === 'laedt' && <p className="small muted">Luftbild wird geladen …</p>}
          {aerialState === 'fehlt' && <p className="small muted">Luftbild nicht verfügbar – Darstellung ohne Luftbild.</p>}
          {aerialState === 'ok' && (
            <label className="check small"><input type="checkbox" checked={aerialOnRoof} onChange={(e) => setAerialOnRoof(e.target.checked)} /> Luftbild auf das Dach projizieren</label>
          )}
        </section>

        <section className="card">
          <h2>2. Dachmodell</h2>
          {mode === 'lod2' && lod2 ? (
            <>
              <p className="small">Automatisch aus dem amtlichen 3D-Gebäudemodell (LoD2). Maße lassen sich je Fläche per Ziegelzählung korrigieren.</p>
              <button type="button" className="btn secondary small" onClick={() => setMode('manuell')}>Stattdessen manuell nachbauen</button>
            </>
          ) : (
            <>
              {lod2 && <button type="button" className="btn secondary small" style={{ marginBottom: 12 }} onClick={() => setMode('lod2')}>Zurück zum 3D-Gebäudemodell</button>}
              <div className="field">
                <label htmlFor="rt">Dachform</label>
                <select id="rt" value={manual.type} onChange={(e) => setM({ type: e.target.value as ManualRoofType })}>
                  <option value="satteldach">Satteldach</option>
                  <option value="walmdach">Walmdach</option>
                  <option value="pultdach">Pultdach</option>
                  <option value="flachdach">Flachdach</option>
                </select>
              </div>
              <div className="row">
                <div className="field"><label className="small" htmlFor="el">Traufe (m)</label><input id="el" type="number" step="0.1" min={2} value={manual.eaveLengthM} onChange={(e) => setM({ eaveLengthM: Number(e.target.value) })} /></div>
                <div className="field"><label className="small" htmlFor="dp">Gebäudetiefe (m)</label><input id="dp" type="number" step="0.1" min={2} value={manual.depthM} onChange={(e) => setM({ depthM: Number(e.target.value) })} /></div>
              </div>
              <div className="row">
                {manual.type !== 'flachdach' && <div className="field"><label className="small" htmlFor="pt">Neigung (°)</label><input id="pt" type="number" min={3} max={70} value={manual.pitchDeg} onChange={(e) => setM({ pitchDeg: Number(e.target.value) })} /></div>}
                <div className="field"><label className="small" htmlFor="wh">Traufhöhe (m)</label><input id="wh" type="number" step="0.5" min={2} value={manual.wallHeightM} onChange={(e) => setM({ wallHeightM: Number(e.target.value) })} /></div>
              </div>
              <div className="field">
                <label className="small" htmlFor="az">Ausrichtung Hauptfläche: {compassLabel(manual.azimuthDeg)} ({manual.azimuthDeg}°)</label>
                <input id="az" type="range" min={0} max={359} value={manual.azimuthDeg} onChange={(e) => setM({ azimuthDeg: Number(e.target.value) })} />
              </div>
              {place && (
                <div className="row">
                  <div className="field"><label className="small" htmlFor="ox">Verschieben O/W (m)</label><input id="ox" type="range" min={-30} max={30} step={0.1} value={manual.offsetX} onChange={(e) => setM({ offsetX: Number(e.target.value) })} /></div>
                  <div className="field"><label className="small" htmlFor="oy">Verschieben N/S (m)</label><input id="oy" type="range" min={-30} max={30} step={0.1} value={manual.offsetY} onChange={(e) => setM({ offsetY: Number(e.target.value) })} /></div>
                </div>
              )}
              <p className="hint">Tipp: Ausrichtung und Verschiebung so einstellen, dass das Modell auf dem Luftbild deckungsgleich mit dem Dach ist.</p>
            </>
          )}
        </section>

        <section className="card">
          <h2>3. Dachflächen</h2>
          <div className="table-wrap">
            <table className="data planes">
              <thead><tr><th></th><th>Fläche</th><th>Maß</th><th>Module</th></tr></thead>
              <tbody>
                {stats.rows.map((r) => (
                  <tr key={r.id} className={r.id === selected ? 'sel' : ''} onClick={() => setSelected(r.id)}>
                    <td onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`${r.name} belegen`} checked={isEnabled(r.id)} onChange={(e) => setEnabled((s) => ({ ...s, [r.id]: e.target.checked }))} />
                    </td>
                    <td>
                      {r.name}{planeScale[r.id] && <span className="badge" title="per Ziegelzählung korrigiert">Ziegelmaß</span>}
                      <div className="small muted">{compassLabel(r.f.azimuthDeg)} · {Math.round(r.f.pitchDeg)}° · {Math.round(r.yf * 100)} %</div>
                    </td>
                    <td className="small nowrap">{num(r.f.widthM)} × {num(r.f.slopeLengthM)} m<div className="muted">{num(r.f.areaM2, 0)} m²</div></td>
                    <td className="nowrap">{r.count}<div className="small muted">{num(r.kWp)} kWp</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="hint">Prozentwert = Ertrag im Vergleich zu einer optimal nach Süden geneigten Fläche.</p>
        </section>

        {sel && selPlane && tc && measured && (
          <section className="card">
            <h2>4. Genaues Maß über die Dachziegel: {selPlane.name}</h2>
            <p className="small">
              Zählen Sie auf der ausgewählten Fläche die Ziegel <b>einer Reihe entlang der Traufe</b> und die <b>Reihen von der Traufe bis zum First</b>, am besten auf einem Foto
              von der Straße. Aus Ziegelanzahl und Ziegelmaß ergibt sich das Dachmaß auf wenige Zentimeter genau.
            </p>
            <div className="field">
              <label className="small" htmlFor="tt">Dachziegel / Dachstein</label>
              <select
                id="tt"
                value={tc.tileId}
                onChange={(e) => {
                  const t = TILE_TYPES.find((x) => x.id === e.target.value)!;
                  setTc({ tileId: t.id, coverWidthCm: t.coverWidthCm, gaugeCm: t.gaugeCm });
                }}
              >
                {TILE_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
              {tileType && tileType.id !== 'eigen' && <div className="hint">{tileType.perM2} Stück/m², Lattweite {tileType.gaugeRangeCm ? `${num(tileType.gaugeRangeCm[0])}–${num(tileType.gaugeRangeCm[1])}` : num(tileType.gaugeCm)} cm. Am genauesten: Abstand von 10 Reihen messen und durch 10 teilen.</div>}
            </div>
            <div className="row">
              <div className="field"><label className="small" htmlFor="cw">Deckbreite (cm)</label><input id="cw" type="number" step="0.1" value={tc.coverWidthCm} onChange={(e) => setTc({ coverWidthCm: Number(e.target.value), tileId: 'eigen' })} /></div>
              <div className="field"><label className="small" htmlFor="gg">Lattweite (cm)</label><input id="gg" type="number" step="0.1" value={tc.gaugeCm} onChange={(e) => setTc({ gaugeCm: Number(e.target.value), tileId: tc.tileId === 'eigen' ? 'eigen' : tc.tileId })} /></div>
            </div>
            <div className="row">
              <div className="field"><label className="small" htmlFor="cc">Ziegel entlang der Traufe</label><input id="cc" type="number" min={1} value={tc.columns} onChange={(e) => setTc({ columns: Number(e.target.value) })} /></div>
              <div className="field"><label className="small" htmlFor="rr">Reihen Traufe → First</label><input id="rr" type="number" min={1} value={tc.rows} onChange={(e) => setTc({ rows: Number(e.target.value) })} /></div>
            </div>
            <label className="check small"><input type="checkbox" checked={showGrid} onChange={(e) => setShowGrid(e.target.checked)} /> Ziegelraster im 3D-Modell anzeigen (zum Abgleich mit Luftbild und Foto)</label>
            <div className="kpis">
              <div className="kpi"><b>{num(measured.widthM, 2)} m</b><span>Breite laut Ziegeln (Modell: {num(sel.widthM, 2)} m)</span></div>
              <div className="kpi"><b>{num(measured.slopeLengthM, 2)} m</b><span>Länge laut Ziegeln (Modell: {num(sel.slopeLengthM, 2)} m)</span></div>
            </div>
            {mode === 'lod2' || canApplyManual ? (
              <button type="button" className="btn small" onClick={applyMeasure}>Ziegelmaß ins Modell übernehmen</button>
            ) : (
              <p className="hint">Im manuellen Modell wird das Ziegelmaß über die Hauptdachfläche übernommen – bitte diese auswählen.</p>
            )}
            {mode === 'lod2' && planeScale[selected!] && (
              <button type="button" className="btn secondary small" style={{ marginLeft: 8 }} onClick={() => setPlaneScale((s) => { const n = { ...s }; delete n[selected!]; return n; })}>Korrektur zurücksetzen</button>
            )}
            <div className="field" style={{ marginTop: 16 }}>
              <div className="label small">Modulausrichtung auf dieser Fläche</div>
              <div className="inline-form">
                {(['hoch', 'quer'] as const).map((o) => (
                  <button key={o} type="button" className="option" aria-pressed={(orientation[selected!] ?? 'hoch') === o} onClick={() => setOrientation((s) => ({ ...s, [selected!]: o }))}>
                    {o === 'hoch' ? 'Hochkant' : 'Quer'}
                  </button>
                ))}
              </div>
            </div>
          </section>
        )}

        <section className="card">
          <h2>{sel ? '5' : '4'}. Module</h2>
          <div className="field">
            <label className="small" htmlFor="mf">Modulformat</label>
            <select id="mf" value={format} onChange={(e) => setFormat(e.target.value as FormatChoice)}>
              {(Object.keys(MODULE_FORMATS) as ModuleFormat[]).map((k) => <option key={k} value={k}>{MODULE_FORMATS[k].label} – {MODULE_FORMATS[k].hint.split(' – ')[0]}, {MODULE_FORMATS[k].wp} Wp</option>)}
              <option value="eigen">Eigene Maße</option>
            </select>
          </div>
          {format === 'eigen' && (
            <div className="row">
              <div className="field"><label className="small" htmlFor="mh">Länge (m)</label><input id="mh" type="number" step="0.01" value={custom.h} onChange={(e) => setCustom({ ...custom, h: Number(e.target.value) })} /></div>
              <div className="field"><label className="small" htmlFor="mw">Breite (m)</label><input id="mw" type="number" step="0.01" value={custom.w} onChange={(e) => setCustom({ ...custom, w: Number(e.target.value) })} /></div>
              <div className="field"><label className="small" htmlFor="mp">Leistung (Wp)</label><input id="mp" type="number" step="5" value={custom.wp} onChange={(e) => setCustom({ ...custom, wp: Number(e.target.value) })} /></div>
            </div>
          )}
          <div className="field">
            <label className="small" htmlFor="mg">Randabstand: {num(margin, 2)} m</label>
            <input id="mg" type="range" min={0.1} max={1} step={0.05} value={margin} onChange={(e) => setMargin(Number(e.target.value))} />
          </div>
          <div className="kpis">
            <div className="kpi"><b>{stats.count}</b><span>Module</span></div>
            <div className="kpi"><b>{num(stats.kWp)} kWp</b><span>Leistung</span></div>
            <div className="kpi"><b>{Math.round(stats.kwh).toLocaleString('de-DE')} kWh</b><span>Ertrag/Jahr (Richtwert)</span></div>
          </div>
          <button type="button" className="btn" disabled={stats.count === 0} onClick={takeOver}>Planung übernehmen &amp; Angebote anfragen</button>
          <p className="hint">Richtwerte für die Planung. Statik, Brandschutzabstände und Verschattung prüft der Fachbetrieb vor Ort.</p>
        </section>
      </aside>
    </div>
  );
}
