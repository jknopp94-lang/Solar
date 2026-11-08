import { CARS, isInServiceArea } from './catalog';
import type { Answers, Contact, RoofFace } from './types';

export const DEFAULT_ANSWERS: Answers = {
  plz: '',
  ownership: '',
  wants: { pv: true, battery: false, wallbox: false, heatpump: false },
  timeline: '',
  financing: '',
  roofShape: '',
  roofCovering: '',
  roofAge: '',
  roofRenovation: '',
  pitch: 35,
  obstacles: '',
  faces: [{ width: 10, length: 6, orientation: 'S' }],
  consumptionKwh: 0,
  consumptionSource: '',
  persons: 3,
  electricityPriceCt: 35,
  meterCabinet: '',
  battery: { backup: 'keine', chemistry: 'egal', expandable: false },
  car: { status: '', modelId: '', companyCar: false, pvSurplus: true, bidirectional: false },
  modules: { fullBlack: false, glassGlass: false, europe: false },
};

export const DEFAULT_CONTACT: Contact = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  street: '',
  city: '',
  callbackTime: '',
  message: '',
};

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' ? (v as Obj) : {});
const str = (v: unknown, max = 200): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const bool = (v: unknown): boolean => v === true;
const num = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
function oneOf<T extends string>(v: unknown, allowed: readonly T[]): T | '' {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : '';
}

const ORIENT = ['S', 'SO', 'SW', 'O', 'W', 'NO', 'NW', 'N'] as const;

/** Wandelt beliebige Client-Daten in ein sauberes Answers-Objekt um (nie dem Client vertrauen). */
export function parseAnswers(input: unknown): Answers {
  const i = obj(input);
  const wants = obj(i.wants);
  const battery = obj(i.battery);
  const car = obj(i.car);
  const modules = obj(i.modules);
  const faces: RoofFace[] = (Array.isArray(i.faces) ? i.faces : [])
    .slice(0, 4)
    .map((f) => {
      const o = obj(f);
      return { width: num(o.width, 0, 60, 0), length: num(o.length, 0, 60, 0), orientation: oneOf(o.orientation, ORIENT) || 'S' };
    })
    .filter((f) => f.width > 0 && f.length > 0);

  return {
    plz: str(i.plz, 5).replace(/\D/g, ''),
    ownership: oneOf(i.ownership, ['efh', 'zfh', 'mfh_etw', 'mieter'] as const),
    wants: { pv: bool(wants.pv), battery: bool(wants.battery), wallbox: bool(wants.wallbox), heatpump: bool(wants.heatpump) },
    timeline: oneOf(i.timeline, ['sofort', '3m', '12m', 'info'] as const),
    financing: oneOf(i.financing, ['kauf', 'kredit', 'miete', 'offen'] as const),
    roofShape: oneOf(i.roofShape, ['satteldach', 'walmdach', 'pultdach', 'flachdach'] as const),
    roofCovering: oneOf(i.roofCovering, ['ziegel', 'beton', 'schiefer', 'bitumen', 'trapezblech', 'faserzement'] as const),
    roofAge: oneOf(i.roofAge, ['neu', 'mittel', 'alt'] as const),
    roofRenovation: oneOf(i.roofRenovation, ['nein', 'geplant', 'unklar'] as const),
    pitch: num(i.pitch, 0, 70, 35),
    obstacles: oneOf(i.obstacles, ['keine', 'wenige', 'viele'] as const),
    faces,
    consumptionKwh: num(i.consumptionKwh, 0, 100000, 0),
    consumptionSource: oneOf(i.consumptionSource, ['rechnung', 'schaetzung'] as const),
    persons: num(i.persons, 1, 10, 3),
    electricityPriceCt: num(i.electricityPriceCt, 10, 80, 35),
    meterCabinet: oneOf(i.meterCabinet, ['neu', 'alt', 'unbekannt'] as const),
    battery: {
      backup: oneOf(battery.backup, ['keine', 'notstrom', 'ersatzstrom'] as const) || 'keine',
      chemistry: oneOf(battery.chemistry, ['lfp', 'egal'] as const) || 'egal',
      expandable: bool(battery.expandable),
    },
    car: {
      status: oneOf(car.status, ['vorhanden', 'geplant'] as const),
      modelId: CARS.some((c) => c.id === car.modelId) ? (car.modelId as string) : '',
      companyCar: bool(car.companyCar),
      pvSurplus: bool(car.pvSurplus),
      bidirectional: bool(car.bidirectional),
    },
    modules: { fullBlack: bool(modules.fullBlack), glassGlass: bool(modules.glassGlass), europe: bool(modules.europe) },
  };
}

export function parseContact(input: unknown): Contact {
  const i = obj(input);
  return {
    firstName: str(i.firstName, 80),
    lastName: str(i.lastName, 80),
    email: str(i.email, 160).toLowerCase(),
    phone: str(i.phone, 40),
    street: str(i.street, 120),
    city: str(i.city, 80),
    callbackTime: oneOf(i.callbackTime, ['vormittags', 'nachmittags', 'abends', 'egal'] as const),
    message: str(i.message, 1500),
  };
}

/** Pflichtfeldprüfung je Schritt. Liefert Fehlermeldungen (leer = ok). */
export function validateAnswers(a: Answers): string[] {
  const e: string[] = [];
  if (!isInServiceArea(a.plz)) e.push('Die Postleitzahl liegt nicht im Einzugsgebiet Dortmund und Umgebung.');
  if (!a.ownership) e.push('Bitte das Eigentumsverhältnis angeben.');
  if (a.ownership === 'mieter') e.push('Das Angebot richtet sich an Eigentümer.');
  if (!a.wants.pv && !a.wants.battery && !a.wants.wallbox) e.push('Bitte mindestens eine Leistung wählen.');
  if (!a.timeline) e.push('Bitte den Zeitplan angeben.');
  if (!a.financing) e.push('Bitte die Finanzierung angeben.');
  if (a.wants.pv) {
    if (!a.roofShape) e.push('Bitte die Dachform angeben.');
    if (!a.roofCovering) e.push('Bitte die Dacheindeckung angeben.');
    if (!a.roofAge) e.push('Bitte das Dachalter angeben.');
    if (a.faces.length === 0) e.push('Bitte mindestens eine Dachfläche mit Maßen angeben.');
  }
  if (!a.consumptionSource) e.push('Bitte den Stromverbrauch angeben.');
  if (a.wants.wallbox && !a.car.modelId) e.push('Bitte das Fahrzeug auswählen.');
  return e;
}

export function validateContact(c: Contact): string[] {
  const e: string[] = [];
  if (!c.firstName || !c.lastName) e.push('Bitte Vor- und Nachname angeben.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c.email)) e.push('Bitte eine gültige E-Mail-Adresse angeben.');
  if (c.phone.replace(/\D/g, '').length < 6) e.push('Bitte eine Telefonnummer angeben.');
  return e;
}
