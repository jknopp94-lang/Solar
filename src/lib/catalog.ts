import type { ModuleFormat, Orientation, RoofCovering, BackupLevel } from './types';

/**
 * Typische Modulformate am Markt (Richtwerte). Die echten Maße/Leistungen
 * variieren je Hersteller um einige Zentimeter bzw. Watt.
 */
export const MODULE_FORMATS: Record<ModuleFormat, { label: string; heightM: number; widthM: number; wp: number; hint: string }> = {
  kompakt: { label: 'Kompakt', heightM: 1.65, widthM: 0.99, wp: 375, hint: 'ca. 1,65 × 0,99 m – für kleine, verwinkelte Flächen' },
  standard: { label: 'Standard', heightM: 1.72, widthM: 1.13, wp: 445, hint: 'ca. 1,72 × 1,13 m – der gängige Allrounder' },
  gross: { label: 'Großformat', heightM: 2.38, widthM: 1.13, wp: 600, hint: 'ca. 2,38 × 1,13 m – viel Leistung auf großen Flächen' },
};

export const ORIENTATIONS: { value: Orientation; label: string; factor: number }[] = [
  { value: 'S', label: 'Süd', factor: 1.0 },
  { value: 'SO', label: 'Südost', factor: 0.95 },
  { value: 'SW', label: 'Südwest', factor: 0.95 },
  { value: 'O', label: 'Ost', factor: 0.83 },
  { value: 'W', label: 'West', factor: 0.83 },
  { value: 'NO', label: 'Nordost', factor: 0.68 },
  { value: 'NW', label: 'Nordwest', factor: 0.68 },
  { value: 'N', label: 'Nord', factor: 0.6 },
];

export const ROOF_COVERINGS: { value: RoofCovering; label: string }[] = [
  { value: 'ziegel', label: 'Tonziegel' },
  { value: 'beton', label: 'Betondachstein' },
  { value: 'schiefer', label: 'Schiefer' },
  { value: 'bitumen', label: 'Bitumen / Dachpappe' },
  { value: 'trapezblech', label: 'Trapez- oder Stehfalzblech' },
  { value: 'faserzement', label: 'Faserzement / Eternit (evtl. asbesthaltig)' },
];

export const BACKUP_LEVELS: { value: BackupLevel; label: string; hint: string }[] = [
  { value: 'keine', label: 'Nicht nötig', hint: 'Speicher nur für mehr Eigenverbrauch' },
  { value: 'notstrom', label: 'Notstrom-Steckdose', hint: 'Einzelne Geräte bei Stromausfall versorgen' },
  { value: 'ersatzstrom', label: 'Ersatzstrom fürs ganze Haus', hint: 'Automatische Umschaltung, Haus läuft weiter' },
];

/** Spezifischer Jahresertrag in Dortmund bei Südausrichtung, ca. 30–35° (kWh/kWp). */
export const SPECIFIC_YIELD_DORTMUND = 900;
/** Einspeisevergütung Teileinspeisung ≤ 10 kWp (Richtwert, sinkt halbjährlich). */
export const FEED_IN_CT = 7.6;

/**
 * E-Auto-Ladedaten (AC). Richtwerte ohne Gewähr – Ausstattungsvarianten
 * können abweichen. v2h: Eignung fürs bidirektionale Laden (Haus versorgen).
 */
export interface CarModel {
  id: string;
  label: string;
  acKw: number;
  phases: 1 | 3;
  v2h: 'ja' | 'eingeschraenkt' | 'nein';
  note?: string;
}

export const CARS: CarModel[] = [
  { id: 'vw-id', label: 'VW ID.3 / ID.4 / ID.5 / ID.7', acKw: 11, phases: 3, v2h: 'eingeschraenkt', note: 'Bidirektional über DC-Wallbox bei passenden Versionen' },
  { id: 'skoda-enyaq', label: 'Škoda Enyaq / Elroq', acKw: 11, phases: 3, v2h: 'eingeschraenkt', note: 'Bidirektional über DC-Wallbox bei passenden Versionen' },
  { id: 'cupra-born', label: 'Cupra Born / Tavascan', acKw: 11, phases: 3, v2h: 'eingeschraenkt' },
  { id: 'tesla-3y', label: 'Tesla Model 3 / Model Y', acKw: 11, phases: 3, v2h: 'nein' },
  { id: 'hyundai-ioniq', label: 'Hyundai Ioniq 5 / Ioniq 6 / Kona', acKw: 11, phases: 3, v2h: 'nein', note: 'V2L (Steckdose am Auto), kein Hausanschluss' },
  { id: 'kia-ev', label: 'Kia EV3 / EV6 / EV9 / Niro EV', acKw: 11, phases: 3, v2h: 'nein' },
  { id: 'bmw', label: 'BMW i4 / iX1 / iX3', acKw: 11, phases: 3, v2h: 'nein' },
  { id: 'mercedes', label: 'Mercedes EQA / EQB / CLA', acKw: 11, phases: 3, v2h: 'nein' },
  { id: 'renault-zoe', label: 'Renault Zoe', acKw: 22, phases: 3, v2h: 'nein' },
  { id: 'renault-5', label: 'Renault 5 / 4 E-Tech', acKw: 11, phases: 3, v2h: 'eingeschraenkt', note: 'Bidirektional per AC je nach Markt/Version' },
  { id: 'smart', label: 'smart #1 / #3', acKw: 22, phases: 3, v2h: 'nein', note: '22 kW je nach Ausstattung' },
  { id: 'nissan-leaf', label: 'Nissan Leaf', acKw: 6.6, phases: 1, v2h: 'ja', note: 'Bidirektional über CHAdeMO-DC-Wallbox' },
  { id: 'stellantis', label: 'Opel Corsa / Peugeot e-208 / Fiat 600e', acKw: 7.4, phases: 1, v2h: 'nein', note: 'Serie einphasig, 11 kW optional' },
  { id: 'mg4', label: 'MG4 / MG ZS EV', acKw: 11, phases: 3, v2h: 'nein' },
  { id: 'byd', label: 'BYD Atto 3 / Dolphin / Seal', acKw: 11, phases: 3, v2h: 'nein' },
  { id: 'phev', label: 'Plug-in-Hybrid (allgemein)', acKw: 3.7, phases: 1, v2h: 'nein' },
  { id: 'offen', label: 'Anderes / noch offen', acKw: 11, phases: 3, v2h: 'nein' },
];

export function findCar(id: string): CarModel | undefined {
  return CARS.find((c) => c.id === id);
}

/**
 * Einzugsgebiet: Dortmund und Umgebung (PLZ-Präfixe).
 * Dortmund 441–443, Bochum 447–448, Lünen 4453x, Castrop-Rauxel 4457x/4458x,
 * Kamen 5917x, Bergkamen 59192, Unna 5942x, Holzwickede 59439, Schwerte 58239,
 * Herdecke 58313, Witten 5845x, Waltrop 45731, Werne 59368, Selm 59379, Fröndenberg 58730.
 */
export const SERVICE_AREA_PREFIXES = [
  '441', '442', '443', '447', '448', '4453', '4457', '4458', '5917', '59192', '5942',
  '59439', '58239', '58313', '5845', '45731', '59368', '59379', '58730',
];

export function isValidPlz(plz: string): boolean {
  return /^\d{5}$/.test(plz);
}

export function plzMatches(plz: string, prefixes: string[]): boolean {
  return prefixes.some((p) => p.length > 0 && plz.startsWith(p));
}

export function isInServiceArea(plz: string): boolean {
  return isValidPlz(plz) && plzMatches(plz, SERVICE_AREA_PREFIXES);
}

export const LABELS = {
  ownership: { efh: 'Eigentümer Einfamilienhaus', zfh: 'Eigentümer Zwei-/Doppelhaus', mfh_etw: 'Eigentümer MFH / WEG', mieter: 'Mieter' },
  timeline: { sofort: 'So schnell wie möglich', '3m': 'In den nächsten 3 Monaten', '12m': 'In 6–12 Monaten', info: 'Nur informieren' },
  financing: { kauf: 'Kauf (Eigenkapital)', kredit: 'Kauf mit Finanzierung', miete: 'Miete / Pacht', offen: 'Noch offen' },
  roofShape: { satteldach: 'Satteldach', walmdach: 'Walmdach', pultdach: 'Pultdach', flachdach: 'Flachdach' },
  roofAge: { neu: 'Jünger als 15 Jahre', mittel: '15–30 Jahre', alt: 'Älter als 30 Jahre' },
  obstacles: { keine: 'Keine', wenige: 'Wenige (z. B. Schornstein)', viele: 'Viele (Gauben, Fenster, …)' },
} as const;
