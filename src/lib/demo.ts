import type { ProviderInput } from './db';
import type { ProviderCaps } from './types';

const base: ProviderCaps = {
  services: { pv: true, battery: true, wallbox: true, heatpump: false, roofRenovation: false },
  mounting: { pitched: true, flat: true, coverings: ['ziegel', 'beton'] },
  modules: { formats: ['standard'], fullBlack: false, glassGlass: false, europe: false, brands: '' },
  battery: { chemistries: ['lfp'], backup: ['keine', 'notstrom'], expandable: true, brands: '' },
  wallbox: { maxKw: 11, pvSurplus: true, phaseSwitching: false, bidirectional: false, eichrecht: false, brands: '' },
  financing: { kauf: true, kredit: false, miete: false },
};

/**
 * Fiktive Beispiel-Anbieter zum Ausprobieren. Vor dem Livegang löschen und
 * durch echte, recherchierte Betriebe ersetzen.
 */
export const DEMO_PROVIDERS: ProviderInput[] = [
  {
    name: 'Demo: Sonnenwerk Dortmund-Süd',
    contactName: 'Max Beispiel', email: 'demo1@example.invalid', phone: '0231 000000', website: '', city: 'Dortmund',
    plzPrefixes: ['441', '442', '58239', '58313'], leadPrice: 60, maxLeadsPerMonth: 20, active: true,
    notes: 'Fiktiver Demo-Datensatz',
    caps: {
      ...base,
      modules: { formats: ['standard', 'gross'], fullBlack: true, glassGlass: true, europe: false, brands: 'Aiko, Trina' },
      battery: { chemistries: ['lfp'], backup: ['keine', 'notstrom', 'ersatzstrom'], expandable: true, brands: 'BYD, Sungrow' },
      wallbox: { maxKw: 11, pvSurplus: true, phaseSwitching: true, bidirectional: false, eichrecht: true, brands: 'go-e, Alfen' },
      financing: { kauf: true, kredit: true, miete: false },
    },
  },
  {
    name: 'Demo: Ruhr Energie Handwerk',
    contactName: 'Erika Muster', email: 'demo2@example.invalid', phone: '0231 000001', website: '', city: 'Lünen',
    plzPrefixes: ['443', '4453', '4457', '4458', '45731', '59379'], leadPrice: 55, maxLeadsPerMonth: 15, active: true,
    notes: 'Fiktiver Demo-Datensatz',
    caps: {
      ...base,
      services: { pv: true, battery: true, wallbox: true, heatpump: true, roofRenovation: true },
      mounting: { pitched: true, flat: true, coverings: ['ziegel', 'beton', 'schiefer', 'bitumen', 'trapezblech'] },
      modules: { formats: ['kompakt', 'standard'], fullBlack: true, glassGlass: false, europe: true, brands: 'Meyer Burger, Solarwatt' },
      battery: { chemistries: ['lfp', 'nmc'], backup: ['keine', 'notstrom'], expandable: true, brands: 'Solarwatt, E3/DC' },
      wallbox: { maxKw: 22, pvSurplus: true, phaseSwitching: true, bidirectional: true, eichrecht: false, brands: 'E3/DC, SMA' },
      financing: { kauf: true, kredit: true, miete: true },
    },
  },
  {
    name: 'Demo: Hellweg Solartechnik',
    contactName: 'Jonas Probe', email: 'demo3@example.invalid', phone: '02303 000002', website: '', city: 'Unna',
    plzPrefixes: ['441', '442', '443', '5917', '59192', '5942', '59439', '58730', '59368'], leadPrice: 70, maxLeadsPerMonth: 30, active: true,
    notes: 'Fiktiver Demo-Datensatz',
    caps: {
      ...base,
      services: { pv: true, battery: true, wallbox: false, heatpump: false, roofRenovation: false },
      mounting: { pitched: true, flat: false, coverings: ['ziegel', 'beton', 'schiefer'] },
      modules: { formats: ['gross'], fullBlack: false, glassGlass: true, europe: false, brands: 'Jinko, Longi' },
      battery: { chemistries: ['lfp'], backup: ['keine', 'notstrom', 'ersatzstrom'], expandable: true, brands: 'Huawei, BYD' },
      financing: { kauf: true, kredit: false, miete: false },
    },
  },
  {
    name: 'Demo: Westfalen PV & Dach',
    contactName: 'Lea Test', email: 'demo4@example.invalid', phone: '0234 000003', website: '', city: 'Bochum',
    plzPrefixes: ['447', '448', '441', '5845'], leadPrice: 50, maxLeadsPerMonth: 10, active: true,
    notes: 'Fiktiver Demo-Datensatz',
    caps: {
      ...base,
      services: { pv: true, battery: true, wallbox: true, heatpump: false, roofRenovation: true },
      mounting: { pitched: true, flat: true, coverings: ['ziegel', 'beton', 'bitumen', 'faserzement'] },
      modules: { formats: ['kompakt', 'standard', 'gross'], fullBlack: true, glassGlass: true, europe: false, brands: 'diverse' },
      wallbox: { maxKw: 11, pvSurplus: true, phaseSwitching: false, bidirectional: false, eichrecht: true, brands: 'Wallbox, Heidelberg' },
      financing: { kauf: true, kredit: true, miete: false },
    },
  },
];
