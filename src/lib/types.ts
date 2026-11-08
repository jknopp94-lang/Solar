// Gemeinsame Typen für Fragebogen, Berechnung, Matching und Admin.

export type Orientation = 'S' | 'SO' | 'SW' | 'O' | 'W' | 'NO' | 'NW' | 'N';
export type RoofShape = 'satteldach' | 'walmdach' | 'pultdach' | 'flachdach';
export type RoofCovering = 'ziegel' | 'beton' | 'schiefer' | 'bitumen' | 'trapezblech' | 'faserzement';
export type ModuleFormat = 'kompakt' | 'standard' | 'gross';
export type BackupLevel = 'keine' | 'notstrom' | 'ersatzstrom';
export type Ownership = 'efh' | 'zfh' | 'mfh_etw' | 'mieter';
export type Timeline = 'sofort' | '3m' | '12m' | 'info';
export type Financing = 'kauf' | 'kredit' | 'miete' | 'offen';
export type Obstacles = 'keine' | 'wenige' | 'viele';
export type RoofAge = 'neu' | 'mittel' | 'alt';

export interface RoofFace {
  /** Breite entlang der Traufe in Metern */
  width: number;
  /** Länge vom First zur Traufe (Sparrenlänge) bzw. Tiefe beim Flachdach in Metern */
  length: number;
  orientation: Orientation;
}

export interface Answers {
  plz: string;
  ownership: Ownership | '';
  wants: { pv: boolean; battery: boolean; wallbox: boolean; heatpump: boolean };
  timeline: Timeline | '';
  financing: Financing | '';

  roofShape: RoofShape | '';
  roofCovering: RoofCovering | '';
  roofAge: RoofAge | '';
  roofRenovation: 'nein' | 'geplant' | 'unklar' | '';
  pitch: number;
  obstacles: Obstacles | '';
  faces: RoofFace[];

  consumptionKwh: number;
  consumptionSource: 'rechnung' | 'schaetzung' | '';
  persons: number;
  electricityPriceCt: number;
  meterCabinet: 'neu' | 'alt' | 'unbekannt' | '';

  battery: { backup: BackupLevel; chemistry: 'lfp' | 'egal'; expandable: boolean };
  car: {
    status: 'vorhanden' | 'geplant' | '';
    modelId: string;
    companyCar: boolean;
    pvSurplus: boolean;
    bidirectional: boolean;
  };
  modules: { fullBlack: boolean; glassGlass: boolean; europe: boolean };
}

export interface Contact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  callbackTime: 'vormittags' | 'nachmittags' | 'abends' | 'egal' | '';
  message: string;
}

/** Leistungsprofil eines Installateurs – Grundlage für das Matching. */
export interface ProviderCaps {
  services: { pv: boolean; battery: boolean; wallbox: boolean; heatpump: boolean; roofRenovation: boolean };
  mounting: { pitched: boolean; flat: boolean; coverings: RoofCovering[] };
  modules: { formats: ModuleFormat[]; fullBlack: boolean; glassGlass: boolean; europe: boolean; brands: string };
  battery: {
    chemistries: ('lfp' | 'nmc')[];
    backup: BackupLevel[];
    expandable: boolean;
    brands: string;
  };
  wallbox: { maxKw: 11 | 22; pvSurplus: boolean; phaseSwitching: boolean; bidirectional: boolean; eichrecht: boolean; brands: string };
  financing: { kauf: boolean; kredit: boolean; miete: boolean };
}

export interface Provider {
  id: number;
  name: string;
  contactName: string;
  email: string;
  phone: string;
  website: string;
  city: string;
  plzPrefixes: string[];
  leadPrice: number;
  maxLeadsPerMonth: number;
  active: boolean;
  notes: string;
  caps: ProviderCaps;
}

export interface FormatResult {
  format: ModuleFormat;
  modules: number;
  kWp: number;
}

export interface RoofAnalysis {
  perFormat: FormatResult[];
  best: FormatResult;
  usableAreaM2: number;
}

export interface Estimate {
  kWp: number;
  yieldKwh: number;
  selfUseKwh: number;
  feedInKwh: number;
  autarkyPercent: number;
  savingsEurYear: number;
  batteryKwh: number;
  costMin: number;
  costMax: number;
  paybackYearsMin: number;
  paybackYearsMax: number;
}

export interface MatchCriterion {
  label: string;
  hard: boolean;
  met: boolean;
}

export interface MatchResult {
  providerId: number;
  name: string;
  city: string;
  score: number;
  kWpWithProvider: number;
  criteria: MatchCriterion[];
}

export type LeadStatus = 'neu' | 'geprueft' | 'verkauft' | 'abgelehnt';

export interface ConsentRecord {
  privacyAt: string;
  contactAt: string;
  textVersion: string;
  providers: { id: number; name: string; at: string }[];
}
