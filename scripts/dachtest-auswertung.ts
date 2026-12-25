// Dachtest, Schritt 2: Aus den Messwerten (modell.json je Haus, ermittelt aus Satellitenbild
// mit 1-m-Raster und Street-View-Foto inkl. Ziegelzählung) das Dachmodell bauen,
// gegen die Google Solar API prüfen und mit Modulen belegen.
// Aufruf: npx tsx scripts/dachtest-auswertung.ts
import fs from 'node:fs';
import path from 'node:path';
import { analyzePlane, compassLabel, yieldFactor } from '../src/lib/roof3d/geometry';
import { layoutModules } from '../src/lib/roof3d/layout';
import { applyTileMeasure, buildManual, type ManualRoof } from '../src/lib/roof3d/manual';
import { measureFromTiles, TILE_TYPES } from '../src/lib/roof3d/tiles';

const DIR = path.resolve('dachtest');
const MODULE = { h: 1.72, w: 1.13, wp: 445 }; // Standardmodul aus dem Katalog
const angDiff = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);

interface Messung {
  roof: ManualRoof;
  tiles?: { typeId: string; alongEave: number; rows: number; coverWidthCm?: number; gaugeCm?: number };
  notiz?: string;
}
interface Seg { pitchDeg: number; azimuthDeg: number; areaM2: number }

const rows: string[] = [];
let ok = 0;
for (const d of fs.readdirSync(DIR).filter((x) => /^\d+$/.test(x)).sort()) {
  const daten = JSON.parse(fs.readFileSync(path.join(DIR, d, 'daten.json'), 'utf8'));
  const mf = path.join(DIR, d, 'modell.json');
  if (!fs.existsSync(mf)) { rows.push(`## ${d} – ${daten.label}\n\nNoch nicht vermessen.\n`); continue; }
  const m: Messung = JSON.parse(fs.readFileSync(mf, 'utf8'));
  let roof = m.roof;
  let tileText = 'keine Ziegelzählung';
  if (m.tiles) {
    const t = TILE_TYPES.find((x) => x.id === m.tiles!.typeId)!;
    const meas = measureFromTiles({ tileId: t.id, coverWidthCm: m.tiles.coverWidthCm ?? t.coverWidthCm, gaugeCm: m.tiles.gaugeCm ?? t.gaugeCm, columns: m.tiles.alongEave, rows: m.tiles.rows });
    roof = applyTileMeasure(roof, meas.widthM, meas.slopeLengthM);
    tileText = `${m.tiles.alongEave} × ${m.tiles.rows} ${t.label} → ${meas.widthM.toFixed(2)} × ${meas.slopeLengthM.toFixed(2)} m`;
  }
  const b = buildManual(roof);
  const segs: Seg[] = (daten.solar.segments as Seg[]).filter((s) => s.areaM2 >= 4);
  const used = new Set<number>();
  const lines: string[] = ['| Fläche | Modell: Richtung / Neigung / Fläche | Google Solar API | Abweichung | Module |', '|---|---|---|---|---|'];
  let modules = 0, kwh = 0, checked = 0, passed = 0;
  for (const p of b.roofPlanes) {
    const f = analyzePlane(p);
    if (f.pitchDeg > 80) continue; // Wände
    // passendes Solar-API-Segment: gleiche Richtung (bei Flachdach: flachstes)
    let best = -1, bestScore = Infinity;
    segs.forEach((s, i) => {
      if (used.has(i)) return;
      const score = f.pitchDeg < 8 ? s.pitchDeg : angDiff(s.azimuthDeg, f.azimuthDeg) + Math.abs(s.pitchDeg - f.pitchDeg);
      if (score < bestScore) { bestScore = score; best = i; }
    });
    const yf = yieldFactor(f.azimuthDeg, f.pitchDeg);
    const lay = yf >= 0.7 ? layoutModules(f.outline, { moduleHeightM: MODULE.h, moduleWidthM: MODULE.w, orientation: 'hoch', marginM: 0.3, gapM: 0.02 }) : [];
    modules += lay.length;
    kwh += (lay.length * MODULE.wp) / 1000 * 900 * yf;
    let cmp = '–', dev = 'kein Gegenstück';
    if (best >= 0 && (f.pitchDeg < 8 || angDiff(segs[best].azimuthDeg, f.azimuthDeg) < 45)) {
      used.add(best);
      const s = segs[best];
      const dA = angDiff(s.azimuthDeg, f.azimuthDeg), dP = Math.abs(s.pitchDeg - f.pitchDeg), dF = (f.areaM2 - s.areaM2) / s.areaM2;
      const good = (f.pitchDeg < 8 || dA <= 15) && dP <= 7 && Math.abs(dF) <= 0.25;
      checked++; if (good) passed++;
      cmp = `${compassLabel(s.azimuthDeg)} ${s.azimuthDeg.toFixed(0)}° / ${s.pitchDeg.toFixed(1)}° / ${s.areaM2.toFixed(0)} m²`;
      dev = `${good ? '✅' : '⚠️'} ${dA.toFixed(0)}° · ${dP.toFixed(1)}° · ${(dF * 100).toFixed(0)} %`;
    }
    lines.push(`| ${p.name} | ${compassLabel(f.azimuthDeg)} ${f.azimuthDeg.toFixed(0)}° / ${f.pitchDeg.toFixed(1)}° / ${f.areaM2.toFixed(0)} m² | ${cmp} | ${dev} | ${lay.length} |`);
  }
  const success = checked > 0 && passed / checked >= 0.5 && modules > 0;
  if (success) ok++;
  const link = Buffer.from(JSON.stringify(roof)).toString('base64url');
  rows.push([
    `## ${d} – ${daten.label} ${success ? '✅' : '⚠️'}`,
    '',
    `Dachform ${roof.type}, Traufe ${roof.eaveLengthM.toFixed(2)} m, Tiefe ${roof.depthM.toFixed(2)} m, Neigung ${roof.pitchDeg}°, Hauptfläche ${compassLabel(roof.azimuthDeg)} (${roof.azimuthDeg}°). Ziegel: ${tileText}.`,
    m.notiz ? `\nBeobachtung: ${m.notiz}\n` : '',
    lines.join('\n'),
    '',
    `**Belegung: ${modules} Module · ${((modules * MODULE.wp) / 1000).toFixed(1)} kWp · ca. ${Math.round(kwh).toLocaleString('de-DE')} kWh/Jahr** (Google Solar API max.: ${daten.solar.maxPanels ?? '–'} Module à ${daten.solar.panel?.wp ?? '–'} Wp)`,
    '',
    `Planer: \`/dachplaner?modell=${link}\``,
    '',
    `![Satellit](${d}/satellit-raster.png) ![Street View](${d}/streetview.jpg) ![3D](${d}/modell-3d.png)`,
    '',
  ].join('\n'));
}
fs.writeFileSync(path.join(DIR, 'bericht.md'), `# Dachtest: 10 zufällige Dächer in Dortmund\n\nErfolgreich modelliert, gegengeprüft und belegt: **${ok}**\n\nPrüfkriterien je Fläche: Richtung ≤ 15°, Neigung ≤ 7°, Fläche ≤ 25 % Abweichung zur Google Solar API.\n\n${rows.join('\n')}`);
console.log(`erfolgreich: ${ok}`);
