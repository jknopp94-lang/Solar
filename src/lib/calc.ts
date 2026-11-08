import { MODULE_FORMATS, ORIENTATIONS, SPECIFIC_YIELD_DORTMUND, FEED_IN_CT } from './catalog';
import type { Answers, Estimate, FormatResult, ModuleFormat, Obstacles, RoofAnalysis, RoofFace, RoofShape } from './types';

/** Randabstand zu First, Traufe und Ortgang in Metern (Montage, Windlast). */
export const EDGE_MARGIN_M = 0.3;

const OBSTACLE_FACTOR: Record<Obstacles, number> = { keine: 1, wenige: 0.9, viele: 0.75 };
/** Flachdach: belegbarer Anteil der Fläche bei Aufständerung (Verschattungsabstände). */
const FLAT_ROOF_COVERAGE = 0.6;

/** Wie viele Module eines Formats passen in ein Rechteck (Hoch- oder Querformat, das bessere zählt). */
export function fitModules(widthM: number, lengthM: number, format: ModuleFormat): number {
  const { heightM, widthM: modW } = MODULE_FORMATS[format];
  const w = widthM - 2 * EDGE_MARGIN_M;
  const l = lengthM - 2 * EDGE_MARGIN_M;
  if (w <= 0 || l <= 0) return 0;
  const portrait = Math.floor(w / modW) * Math.floor(l / heightM);
  const landscape = Math.floor(w / heightM) * Math.floor(l / modW);
  return Math.max(portrait, landscape);
}

function modulesOnFace(face: RoofFace, format: ModuleFormat, shape: RoofShape | '', obstacles: Obstacles | ''): number {
  const factor = OBSTACLE_FACTOR[obstacles || 'keine'];
  if (shape === 'flachdach') {
    const { heightM, widthM } = MODULE_FORMATS[format];
    const area = Math.max(0, face.width - 2 * EDGE_MARGIN_M) * Math.max(0, face.length - 2 * EDGE_MARGIN_M);
    return Math.floor((area * FLAT_ROOF_COVERAGE * factor) / (heightM * widthM));
  }
  // Walmdach: Trapez-/Dreiecksflächen – grob 80 % des Rechtecks nutzbar.
  const shapeFactor = shape === 'walmdach' ? 0.8 : 1;
  return Math.floor(fitModules(face.width, face.length, format) * factor * shapeFactor);
}

export function analyzeRoof(faces: RoofFace[], shape: RoofShape | '', obstacles: Obstacles | ''): RoofAnalysis {
  const formats = Object.keys(MODULE_FORMATS) as ModuleFormat[];
  const perFormat: FormatResult[] = formats.map((format) => {
    const modules = faces.reduce((sum, f) => sum + modulesOnFace(f, format, shape, obstacles), 0);
    return { format, modules, kWp: round1((modules * MODULE_FORMATS[format].wp) / 1000) };
  });
  const best = perFormat.reduce((a, b) => (b.kWp > a.kWp ? b : a));
  const usableAreaM2 = round1(
    faces.reduce((s, f) => s + Math.max(0, f.width - 2 * EDGE_MARGIN_M) * Math.max(0, f.length - 2 * EDGE_MARGIN_M), 0),
  );
  return { perFormat, best, usableAreaM2 };
}

/** Bester kWp-Wert, den ein Anbieter mit seinem Modulsortiment erreicht. */
export function bestKwpFor(analysis: RoofAnalysis, formats: ModuleFormat[]): number {
  return analysis.perFormat.filter((r) => formats.includes(r.format)).reduce((m, r) => Math.max(m, r.kWp), 0);
}

function orientationFactor(face: RoofFace, shape: RoofShape | ''): number {
  if (shape === 'flachdach') return 0.92; // Aufständerung Süd/Ost-West gemittelt
  return ORIENTATIONS.find((o) => o.value === face.orientation)?.factor ?? 0.85;
}

function pitchFactor(pitch: number, shape: RoofShape | ''): number {
  if (shape === 'flachdach') return 1;
  if (pitch < 15) return 0.93;
  if (pitch > 50) return 0.9;
  return 1;
}

/** Verbrauchsschätzung nach Personen, wenn keine Stromrechnung vorliegt. */
export function estimateConsumption(persons: number, heatpump: boolean, wallbox: boolean): number {
  const base = [0, 1800, 2700, 3500, 4200, 5000][Math.min(Math.max(persons, 1), 5)];
  return base + (heatpump ? 3500 : 0) + (wallbox ? 2000 : 0);
}

export function suggestBatteryKwh(kWp: number, consumptionKwh: number): number {
  const raw = Math.min(kWp, consumptionKwh / 1000);
  return Math.max(5, Math.round(raw));
}

export function computeEstimate(answers: Answers, analysis: RoofAnalysis): Estimate {
  const kWp = analysis.best.kWp;
  const fmt = MODULE_FORMATS[analysis.best.format];
  // Ertrag je Dachfläche gewichtet nach deren Modulanzahl im besten Format.
  let yieldKwh = 0;
  for (const face of answers.faces) {
    const mods = modulesOnFace(face, analysis.best.format, answers.roofShape, answers.obstacles);
    yieldKwh += ((mods * fmt.wp) / 1000) * SPECIFIC_YIELD_DORTMUND * orientationFactor(face, answers.roofShape);
  }
  yieldKwh = Math.round(yieldKwh * pitchFactor(answers.pitch, answers.roofShape));

  const consumption = answers.consumptionKwh > 0 ? answers.consumptionKwh : estimateConsumption(answers.persons, answers.wants.heatpump, answers.wants.wallbox);
  const withBattery = answers.wants.battery;
  const batteryKwh = withBattery ? suggestBatteryKwh(kWp, consumption) : 0;

  // Vereinfachtes Eigenverbrauchsmodell: Anteil der Erzeugung und Deckelung über Autarkie.
  const selfUse = Math.round(Math.min(yieldKwh * (withBattery ? 0.6 : 0.3), consumption * (withBattery ? 0.7 : 0.35)));
  const feedIn = Math.max(0, yieldKwh - selfUse);
  const price = (answers.electricityPriceCt > 0 ? answers.electricityPriceCt : 35) / 100;
  const savings = Math.round(selfUse * price + feedIn * (FEED_IN_CT / 100));

  // Marktrichtwerte inkl. Montage, 0 % MwSt.
  let costMin = kWp * 1150 + 1500;
  let costMax = kWp * 1550 + 2500;
  if (withBattery) {
    costMin += batteryKwh * 450 + 800;
    costMax += batteryKwh * 750 + 1500;
  }
  if (answers.wants.wallbox) {
    costMin += 1100;
    costMax += 2500;
  }
  costMin = roundTo(costMin, 500);
  costMax = roundTo(costMax, 500);

  return {
    kWp,
    yieldKwh,
    selfUseKwh: selfUse,
    feedInKwh: feedIn,
    autarkyPercent: consumption > 0 ? Math.min(100, Math.round((selfUse / consumption) * 100)) : 0,
    savingsEurYear: savings,
    batteryKwh,
    costMin,
    costMax,
    paybackYearsMin: savings > 0 ? round1(costMin / savings) : 0,
    paybackYearsMax: savings > 0 ? round1(costMax / savings) : 0,
  };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
function roundTo(n: number, step: number): number {
  return Math.round(n / step) * step;
}
