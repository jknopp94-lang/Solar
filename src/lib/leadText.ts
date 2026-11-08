import { BACKUP_LEVELS, LABELS, MODULE_FORMATS, ROOF_COVERINGS, findCar } from './catalog';
import type { Lead } from './db';

/** Klartext-Zusammenfassung eines Leads für die Übergabe an einen Fachbetrieb. */
export function leadSummary(l: Lead): string {
  const a = l.answers;
  const c = l.contact;
  const lines: string[] = [];
  lines.push(`Anfrage vom ${l.createdAt.slice(0, 10)} – Qualität ${l.grade} (${l.score}/100)`, '');
  lines.push('KONTAKT', `${c.firstName} ${c.lastName}`, [c.street, `${a.plz} ${c.city}`.trim()].filter(Boolean).join(', '), `Tel.: ${c.phone}`, `E-Mail: ${c.email}`);
  if (c.callbackTime) lines.push(`Erreichbar: ${c.callbackTime}`);
  lines.push('', 'PROJEKT');
  lines.push(`Gewünscht: ${[a.wants.pv && 'PV-Anlage', a.wants.battery && 'Speicher', a.wants.wallbox && 'Wallbox', a.wants.heatpump && 'Wärmepumpe'].filter(Boolean).join(', ')}`);
  lines.push(`Eigentum: ${a.ownership ? LABELS.ownership[a.ownership] : '–'}`);
  lines.push(`Zeitplan: ${a.timeline ? LABELS.timeline[a.timeline] : '–'} · Finanzierung: ${a.financing ? LABELS.financing[a.financing] : '–'}`);
  if (a.wants.pv) {
    lines.push('', 'DACH');
    lines.push(`${a.roofShape ? LABELS.roofShape[a.roofShape] : '–'}, ${ROOF_COVERINGS.find((r) => r.value === a.roofCovering)?.label ?? '–'}, Neigung ca. ${a.pitch}°`);
    lines.push(`Dachalter: ${a.roofAge ? LABELS.roofAge[a.roofAge] : '–'}${a.roofRenovation ? ` (Sanierung: ${a.roofRenovation})` : ''} · Hindernisse: ${a.obstacles ? LABELS.obstacles[a.obstacles] : '–'}`);
    a.faces.forEach((f, i) => lines.push(`Fläche ${i + 1}: ${f.width} × ${f.length} m, ${f.orientation}`));
    if (l.analysis) lines.push(`Empfohlen: ${MODULE_FORMATS[l.analysis.best.format].label}-Module, ${l.analysis.best.modules} Stück ≈ ${l.analysis.best.kWp} kWp`);
    const wishes = [a.modules.fullBlack && 'Full-Black', a.modules.glassGlass && 'Glas-Glas', a.modules.europe && 'EU-Fertigung'].filter(Boolean);
    if (wishes.length) lines.push(`Modulwünsche: ${wishes.join(', ')}`);
  }
  lines.push('', 'STROM');
  lines.push(`Verbrauch: ${a.consumptionKwh} kWh/a (${a.consumptionSource === 'rechnung' ? 'laut Rechnung' : 'geschätzt'}) · Preis: ${a.electricityPriceCt} ct/kWh · Zählerschrank: ${a.meterCabinet || '–'}`);
  if (l.estimate) lines.push(`Schätzung: ${l.estimate.yieldKwh} kWh/a Ertrag, ${l.estimate.autarkyPercent} % Autarkie`);
  if (a.wants.battery) {
    lines.push('', 'SPEICHER');
    lines.push(`Notstrom: ${BACKUP_LEVELS.find((b) => b.value === a.battery.backup)?.label} · Chemie: ${a.battery.chemistry === 'lfp' ? 'LFP bevorzugt' : 'egal'} · erweiterbar: ${a.battery.expandable ? 'ja' : 'nein'}`);
    if (l.estimate?.batteryKwh) lines.push(`Empfohlene Größe: ca. ${l.estimate.batteryKwh} kWh`);
  }
  if (a.wants.wallbox) {
    const car = findCar(a.car.modelId);
    lines.push('', 'WALLBOX');
    lines.push(`Fahrzeug: ${car?.label ?? '–'} (${a.car.status || '–'})${car ? `, lädt ${car.phases}-phasig bis ${car.acKw} kW` : ''}`);
    lines.push(`PV-Überschussladen: ${a.car.pvSurplus ? 'ja' : 'nein'} · Dienstwagen/Eichrecht: ${a.car.companyCar ? 'ja' : 'nein'} · bidirektional: ${a.car.bidirectional ? 'ja' : 'nein'}`);
  }
  if (c.message) lines.push('', 'NACHRICHT DES KUNDEN', c.message);
  return lines.join('\n');
}
