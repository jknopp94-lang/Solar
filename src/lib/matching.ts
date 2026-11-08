import { MODULE_FORMATS, findCar, plzMatches } from './catalog';
import { bestKwpFor } from './calc';
import type { Answers, MatchCriterion, MatchResult, Provider, RoofAnalysis } from './types';

/** Mindestanteil der optimal möglichen Leistung, den ein Anbieter mit seinem Modulsortiment erreichen muss. */
export const MIN_FORMAT_RATIO = 0.85;

export function roofNeedsRenovation(a: Answers): boolean {
  return a.roofAge === 'alt' && (a.roofRenovation === 'geplant' || a.roofRenovation === 'unklar');
}

/** Bewertet einen einzelnen Anbieter gegen die Kundenanforderungen. */
export function evaluateProvider(a: Answers, analysis: RoofAnalysis, p: Provider): MatchResult {
  const c: MatchCriterion[] = [];
  const hard = (label: string, met: boolean) => c.push({ label, hard: true, met });
  const soft = (label: string, met: boolean) => c.push({ label, hard: false, met });
  const caps = p.caps;

  hard('Einzugsgebiet umfasst Ihre PLZ', plzMatches(a.plz, p.plzPrefixes));

  // Leistungen
  if (a.wants.pv) hard('Photovoltaik-Montage', caps.services.pv);
  if (a.wants.battery) hard('Batteriespeicher', caps.services.battery);
  if (a.wants.wallbox) hard('Wallbox-Installation', caps.services.wallbox);
  if (a.wants.heatpump) soft('Wärmepumpe aus einer Hand', caps.services.heatpump);

  // Dach
  if (a.wants.pv) {
    if (a.roofShape === 'flachdach') hard('Montage auf Flachdach', caps.mounting.flat);
    else if (a.roofShape) hard('Montage auf Steildach', caps.mounting.pitched);
    if (a.roofCovering) hard('Erfahrung mit Ihrer Dacheindeckung', caps.mounting.coverings.includes(a.roofCovering));
    if (roofNeedsRenovation(a)) soft('Dachsanierung aus einer Hand', caps.services.roofRenovation);

    // Modulformat: Der Kern des Abgleichs – passt das Sortiment zu den Dachmaßen?
    const bestKwp = analysis.best.kWp;
    const providerKwp = bestKwpFor(analysis, caps.modules.formats);
    if (bestKwp > 0) {
      hard(
        `Modulsortiment nutzt Ihr Dach gut (≥ ${Math.round(MIN_FORMAT_RATIO * 100)} % der möglichen Leistung)`,
        providerKwp / bestKwp >= MIN_FORMAT_RATIO,
      );
      soft(`Optimales Modulformat im Programm (${MODULE_FORMATS[analysis.best.format].label})`, caps.modules.formats.includes(analysis.best.format));
    }
    if (a.modules.fullBlack) soft('Full-Black-Module', caps.modules.fullBlack);
    if (a.modules.glassGlass) soft('Glas-Glas-Module', caps.modules.glassGlass);
    if (a.modules.europe) soft('Module aus europäischer Fertigung', caps.modules.europe);
  }

  // Speicher
  if (a.wants.battery) {
    if (a.battery.backup === 'ersatzstrom') hard('Ersatzstrom fürs ganze Haus', caps.battery.backup.includes('ersatzstrom'));
    if (a.battery.backup === 'notstrom')
      hard('Notstrom-Funktion', caps.battery.backup.includes('notstrom') || caps.battery.backup.includes('ersatzstrom'));
    if (a.battery.chemistry === 'lfp') soft('LFP-Speicher (Lithium-Eisenphosphat)', caps.battery.chemistries.includes('lfp'));
    if (a.battery.expandable) soft('Speicher später erweiterbar', caps.battery.expandable);
  }

  // Wallbox
  if (a.wants.wallbox) {
    const car = findCar(a.car.modelId);
    if (a.car.companyCar) hard('Eichrechtskonforme Wallbox (Dienstwagen-Abrechnung)', caps.wallbox.eichrecht);
    if (a.car.bidirectional && car && car.v2h !== 'nein') hard('Bidirektionales Laden', caps.wallbox.bidirectional);
    if (car && car.acKw >= 22) soft('22-kW-Wallbox passend zu Ihrem Fahrzeug', caps.wallbox.maxKw >= 22);
    if (a.car.pvSurplus) soft('PV-Überschussladen', caps.wallbox.pvSurplus);
    if (a.car.pvSurplus && car?.phases === 1) soft('1/3-Phasen-Umschaltung (wichtig für einphasig ladende Autos)', caps.wallbox.phaseSwitching);
  }

  // Finanzierung
  if (a.financing === 'miete') hard('Mietmodell angeboten', caps.financing.miete);
  if (a.financing === 'kredit') soft('Finanzierung über den Anbieter', caps.financing.kredit);

  const softs = c.filter((x) => !x.hard);
  const softRatio = softs.length ? softs.filter((x) => x.met).length / softs.length : 1;
  const providerKwp = a.wants.pv ? bestKwpFor(analysis, caps.modules.formats) : 0;
  const kwpRatio = a.wants.pv && analysis.best.kWp > 0 ? providerKwp / analysis.best.kWp : 1;
  const score = Math.round(100 * (0.7 * softRatio + 0.3 * kwpRatio));

  return { providerId: p.id, name: p.name, city: p.city, score, kWpWithProvider: providerKwp, criteria: c };
}

export function isEligible(m: MatchResult): boolean {
  return m.criteria.every((x) => !x.hard || x.met);
}

/** Liefert alle aktiven Anbieter, die sämtliche Pflichtkriterien erfüllen – bestes Ergebnis zuerst. */
export function matchProviders(a: Answers, analysis: RoofAnalysis, providers: Provider[], limit = 5): MatchResult[] {
  return providers
    .filter((p) => p.active)
    .map((p) => evaluateProvider(a, analysis, p))
    .filter(isEligible)
    .sort((x, y) => y.score - x.score || y.kWpWithProvider - x.kWpWithProvider)
    .slice(0, limit);
}
