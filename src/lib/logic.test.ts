import { describe, expect, it } from 'vitest';
import { analyzeRoof, computeEstimate, fitModules } from './calc';
import { isInServiceArea } from './catalog';
import { evaluateProvider, isEligible, matchProviders } from './matching';
import { DEFAULT_ANSWERS, DEFAULT_CONTACT, parseAnswers, validateAnswers } from './normalize';
import { scoreLead } from './scoring';
import { DEMO_PROVIDERS } from './demo';
import type { Answers, Provider } from './types';

const providers: Provider[] = DEMO_PROVIDERS.map((p, i) => ({ ...p, id: i + 1 }));

function answers(over: Partial<Answers> = {}): Answers {
  return {
    ...DEFAULT_ANSWERS,
    plz: '44135',
    ownership: 'efh',
    timeline: 'sofort',
    financing: 'kauf',
    roofShape: 'satteldach',
    roofCovering: 'ziegel',
    roofAge: 'mittel',
    obstacles: 'keine',
    consumptionSource: 'rechnung',
    consumptionKwh: 4500,
    ...over,
  };
}

describe('Einzugsgebiet', () => {
  it('erkennt Dortmund und Umgebung', () => {
    expect(isInServiceArea('44135')).toBe(true);
    expect(isInServiceArea('59423')).toBe(true); // Unna
    expect(isInServiceArea('44534')).toBe(true); // Lünen
    expect(isInServiceArea('50667')).toBe(false); // Köln
    expect(isInServiceArea('4413')).toBe(false);
  });
});

describe('Dachbelegung', () => {
  it('wählt das bessere aus Hoch- und Querformat', () => {
    // 10 × 6 m, nutzbar 9,4 × 5,4 m
    expect(fitModules(10, 6, 'standard')).toBe(8 * 3);
    expect(fitModules(10, 6, 'gross')).toBe(Math.max(8 * 2, 3 * 4));
  });

  it('findet je nach Dachmaß ein anderes optimales Format', () => {
    const small = analyzeRoof([{ width: 10, length: 6, orientation: 'S' }], 'satteldach', 'keine');
    expect(small.best.format).toBe('standard');
    // Großes Dach mit 3 m Sparrenlänge: Großformat-Module hochkant gewinnen
    const wideStrip = analyzeRoof([{ width: 12, length: 3, orientation: 'S' }], 'pultdach', 'keine');
    expect(wideStrip.best.format).toBe('gross');
    // Kleiner Streifen 7 × 2,3 m: nur kompakte Module passen hochkant
    const smallStrip = analyzeRoof([{ width: 7, length: 2.3, orientation: 'S' }], 'pultdach', 'keine');
    expect(smallStrip.best.format).toBe('kompakt');
  });

  it('liefert bei zu kleinen Flächen 0 Module', () => {
    expect(fitModules(1, 1, 'standard')).toBe(0);
  });
});

describe('Wirtschaftlichkeit', () => {
  it('berechnet plausible Werte für ein 10-kWp-Dach in Dortmund', () => {
    const a = answers();
    const e = computeEstimate(a, analyzeRoof(a.faces, a.roofShape, a.obstacles));
    expect(e.kWp).toBeGreaterThan(9);
    expect(e.yieldKwh / e.kWp).toBeGreaterThan(800);
    expect(e.yieldKwh / e.kWp).toBeLessThan(1000);
    expect(e.costMin).toBeLessThan(e.costMax);
    expect(e.savingsEurYear).toBeGreaterThan(0);
  });
});

describe('Matching', () => {
  it('schließt Anbieter außerhalb des Einzugsgebiets aus', () => {
    const a = answers({ plz: '44787' }); // Bochum
    const analysis = analyzeRoof(a.faces, a.roofShape, a.obstacles);
    const ids = matchProviders(a, analysis, providers).map((m) => m.name);
    expect(ids).toEqual(['Demo: Westfalen PV & Dach']);
  });

  it('verlangt Ersatzstrom, wenn der Kunde ihn braucht', () => {
    const a = answers({ wants: { pv: true, battery: true, wallbox: false, heatpump: false }, battery: { backup: 'ersatzstrom', chemistry: 'egal', expandable: false } });
    const analysis = analyzeRoof(a.faces, a.roofShape, a.obstacles);
    for (const m of matchProviders(a, analysis, providers)) {
      const p = providers.find((x) => x.id === m.providerId)!;
      expect(p.caps.battery.backup).toContain('ersatzstrom');
    }
  });

  it('schließt Anbieter aus, deren Modulformat das Dach schlecht nutzt', () => {
    // schmaler Streifen (7 × 2,3 m): kompakte Module gewinnen, der reine Großformat-Anbieter fällt durch
    const a = answers({ faces: [{ width: 7, length: 2.3, orientation: 'S' }], roofShape: 'pultdach' });
    const analysis = analyzeRoof(a.faces, a.roofShape, a.obstacles);
    const hellweg = evaluateProvider(a, analysis, providers[2]);
    expect(isEligible(hellweg)).toBe(false);
  });

  it('fordert bidirektionales Laden nur bei geeignetem Fahrzeug', () => {
    const wallbox = { pv: true, battery: false, wallbox: true, heatpump: false };
    const leaf = answers({ wants: wallbox, plz: '44532', car: { status: 'vorhanden', modelId: 'nissan-leaf', companyCar: false, pvSurplus: true, bidirectional: true } });
    const analysis = analyzeRoof(leaf.faces, leaf.roofShape, leaf.obstacles);
    expect(matchProviders(leaf, analysis, providers).map((m) => m.name)).toEqual(['Demo: Ruhr Energie Handwerk']);
  });
});

describe('Eingabeprüfung und Bewertung', () => {
  it('bereinigt manipulierte Eingaben', () => {
    const a = parseAnswers({ plz: '44135<script>', ownership: 'chef', faces: [{ width: 999, length: -3 }], pitch: 'x' });
    expect(a.plz).toBe('44135');
    expect(a.ownership).toBe('');
    expect(a.faces).toEqual([]);
    expect(a.pitch).toBe(35);
  });

  it('lehnt Mieter ab', () => {
    expect(validateAnswers(answers({ ownership: 'mieter' }))).toContain('Das Angebot richtet sich an Eigentümer.');
  });

  it('bewertet kaufbereite, gut vorbereitete Kunden mit A', () => {
    const a = answers({ wants: { pv: true, battery: true, wallbox: false, heatpump: false } });
    const e = computeEstimate(a, analyzeRoof(a.faces, a.roofShape, a.obstacles));
    const s = scoreLead(a, { ...DEFAULT_CONTACT, phone: '0231 1234', street: 'Musterweg 1' }, e, 2);
    expect(s.grade).toBe('A');
    const weak = scoreLead(answers({ timeline: 'info', financing: 'offen', consumptionSource: 'schaetzung' }), DEFAULT_CONTACT, e, 0);
    expect(weak.grade).toBe('C');
  });
});
