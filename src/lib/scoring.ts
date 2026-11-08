import type { Answers, Contact, Estimate } from './types';

export interface LeadScore {
  points: number;
  grade: 'A' | 'B' | 'C';
  reasons: string[];
}

/**
 * Qualitätsbewertung eines Leads (0–100). Je höher, desto kaufbereiter und
 * besser vorbereitet ist der Kunde – Grundlage für den Lead-Preis.
 */
export function scoreLead(a: Answers, contact: Contact, estimate: Estimate | null, photoCount: number): LeadScore {
  let p = 0;
  const reasons: string[] = [];
  const add = (n: number, why: string) => {
    p += n;
    if (n !== 0) reasons.push(`${n > 0 ? '+' : ''}${n} ${why}`);
  };

  add({ sofort: 25, '3m': 20, '12m': 10, info: 2, '': 0 }[a.timeline], 'Zeitplan');
  add({ efh: 15, zfh: 13, mfh_etw: 6, mieter: 0, '': 0 }[a.ownership], 'Eigentumsverhältnis');
  add({ kauf: 12, kredit: 10, miete: 7, offen: 3, '': 0 }[a.financing], 'Finanzierung geklärt');
  if (a.consumptionSource === 'rechnung') add(8, 'Verbrauch laut Stromrechnung');
  if (photoCount >= 2) add(12, 'Fotos von Dach und Zählerschrank');
  else if (photoCount === 1) add(6, 'Foto hochgeladen');
  if (estimate && estimate.kWp >= 8) add(10, 'Anlagengröße ≥ 8 kWp');
  else if (estimate && estimate.kWp >= 4) add(5, 'Anlagengröße ≥ 4 kWp');
  if (a.wants.battery) add(4, 'Speicher gewünscht');
  if (a.wants.wallbox) add(3, 'Wallbox gewünscht');
  if (contact.phone.trim()) add(4, 'Telefonnummer angegeben');
  if (contact.street.trim()) add(4, 'Adresse angegeben');
  if (a.roofCovering === 'faserzement') add(-10, 'Eindeckung evtl. asbesthaltig');
  if (a.roofAge === 'alt' && a.roofRenovation === 'nein') add(-5, 'Altes Dach ohne Sanierungsplan');

  const points = Math.max(0, Math.min(100, p));
  const grade = points >= 70 ? 'A' : points >= 45 ? 'B' : 'C';
  return { points, grade, reasons };
}
