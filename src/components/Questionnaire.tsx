'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { analyzeRoof, computeEstimate, estimateConsumption, suggestBatteryKwh } from '@/lib/calc';
import { BACKUP_LEVELS, CARS, LABELS, MODULE_FORMATS, ORIENTATIONS, ROOF_COVERINGS, findCar, isInServiceArea, isValidPlz } from '@/lib/catalog';
import { CONSENT_CONTACT, CONSENT_PRIVACY, CONSENT_PROVIDERS, RANKING_NOTICE } from '@/lib/legal';
import { DEFAULT_ANSWERS, DEFAULT_CONTACT, validateContact } from '@/lib/normalize';
import type { Answers, Contact, MatchResult, RoofFace } from '@/lib/types';

type StepId = 'start' | 'projekt' | 'dach' | 'strom' | 'speicher' | 'auto' | 'wuensche' | 'fotos' | 'kontakt' | 'auswahl' | 'danke';

const MAX_PROVIDERS = 3;
const MAX_PHOTO_MB = 8;
const eur = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 0 }) + ' €';
const num = (n: number, d = 0) => n.toLocaleString('de-DE', { maximumFractionDigits: d });

function Options<T extends string>(props: { value: T | ''; onChange: (v: T) => void; options: { value: T; label: string; hint?: string }[] }) {
  return (
    <div className="options">
      {props.options.map((o) => (
        <button type="button" key={o.value} className="option" aria-pressed={props.value === o.value} onClick={() => props.onChange(o.value)}>
          {o.label}
          {o.hint && <small>{o.hint}</small>}
        </button>
      ))}
    </div>
  );
}

function Check(props: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="check">
      <input type="checkbox" checked={props.checked} onChange={(e) => props.onChange(e.target.checked)} />
      <span>{props.children}</span>
    </label>
  );
}

function entries<K extends string>(rec: Record<K, string>): { value: K; label: string }[] {
  return (Object.keys(rec) as K[]).map((k) => ({ value: k, label: rec[k] }));
}

export default function Questionnaire() {
  const [a, setA] = useState<Answers>(DEFAULT_ANSWERS);
  const [contact, setContact] = useState<Contact>(DEFAULT_CONTACT);
  const [step, setStep] = useState<StepId>('start');
  const [errors, setErrors] = useState<string[]>([]);
  const [photos, setPhotos] = useState<{ roof: File | null; meter: File | null }>({ roof: null, meter: null });
  const [consent, setConsent] = useState({ privacy: false, contact: false, providers: false });
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [lead, setLead] = useState<{ id: string; token: string; matches: MatchResult[] } | null>(null);
  const [selected, setSelected] = useState<number[]>([]);
  const [honeypot, setHoneypot] = useState('');
  const startedAt = useRef(Date.now());
  const topRef = useRef<HTMLDivElement>(null);

  const set = (patch: Partial<Answers>) => setA((prev) => ({ ...prev, ...patch }));
  const [fromPlanner, setFromPlanner] = useState<{ modules: number; kWp: number; module: string; address: string } | null>(null);

  // Übernahme aus dem 3D-Dachplaner (/dachplaner → „Planung übernehmen“)
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('planer')) return;
    try {
      const raw = sessionStorage.getItem('solar-dachplaner');
      if (!raw) return;
      const d = JSON.parse(raw) as { roofShape?: string; pitch?: number; faces?: RoofFace[]; planned?: { modules: number; kWp: number; module: string; address: string } };
      const shapes = ['satteldach', 'walmdach', 'pultdach', 'flachdach'];
      setA((prev) => ({
        ...prev,
        wants: { ...prev.wants, pv: true },
        roofShape: shapes.includes(d.roofShape ?? '') ? (d.roofShape as Answers['roofShape']) : prev.roofShape,
        pitch: typeof d.pitch === 'number' ? d.pitch : prev.pitch,
        faces: Array.isArray(d.faces) && d.faces.length ? d.faces.slice(0, 4) : prev.faces,
      }));
      if (d.planned) setFromPlanner(d.planned);
      topRef.current?.scrollIntoView({ block: 'start' });
    } catch {
      /* ungültige Daten ignorieren */
    }
  }, []);

  const steps: StepId[] = useMemo(() => {
    const s: StepId[] = ['start', 'projekt'];
    if (a.wants.pv) s.push('dach');
    s.push('strom');
    if (a.wants.battery) s.push('speicher');
    if (a.wants.wallbox) s.push('auto');
    if (a.wants.pv) s.push('wuensche');
    s.push('fotos', 'kontakt', 'auswahl', 'danke');
    return s;
  }, [a.wants.pv, a.wants.battery, a.wants.wallbox]);

  const idx = steps.indexOf(step);
  const questionSteps = steps.length - 2; // ohne Auswahl/Danke
  const progress = Math.min(100, Math.round((idx / questionSteps) * 100));

  const analysis = useMemo(() => (a.wants.pv && a.faces.length ? analyzeRoof(a.faces, a.roofShape, a.obstacles) : null), [a.wants.pv, a.faces, a.roofShape, a.obstacles]);
  const consumption = a.consumptionSource === 'rechnung' && a.consumptionKwh > 0 ? a.consumptionKwh : estimateConsumption(a.persons, a.wants.heatpump, a.wants.wallbox);
  const estimate = useMemo(() => (analysis ? computeEstimate({ ...a, consumptionKwh: consumption }, analysis) : null), [a, analysis, consumption]);
  const car = findCar(a.car.modelId);

  // Vorschau: Anzahl passender Betriebe, sobald der Kontaktschritt erreicht ist.
  useEffect(() => {
    if (step !== 'kontakt') return;
    setPreviewCount(null);
    fetch('/api/vorschau', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ answers: { ...a, consumptionKwh: consumption } }) })
      .then((r) => r.json())
      .then((d) => setPreviewCount(typeof d.count === 'number' ? d.count : null))
      .catch(() => setPreviewCount(null));
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  function go(to: StepId) {
    setErrors([]);
    setStep(to);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function validateStep(): string[] {
    const e: string[] = [];
    switch (step) {
      case 'start':
        if (!isValidPlz(a.plz)) e.push('Bitte eine 5-stellige Postleitzahl eingeben.');
        else if (!isInServiceArea(a.plz)) e.push('Wir sind aktuell nur in Dortmund und Umgebung aktiv.');
        if (!a.ownership) e.push('Bitte angeben, ob Sie Eigentümer sind.');
        if (a.ownership === 'mieter') e.push('Unser Angebot richtet sich an Eigentümer – als Mieter sprechen Sie bitte zuerst mit Ihrem Vermieter.');
        if (!a.wants.pv && !a.wants.battery && !a.wants.wallbox) e.push('Bitte mindestens eine Leistung auswählen.');
        break;
      case 'projekt':
        if (!a.timeline) e.push('Bitte den Zeitplan angeben.');
        if (!a.financing) e.push('Bitte angeben, wie Sie finanzieren möchten.');
        break;
      case 'dach':
        if (!a.roofShape) e.push('Bitte die Dachform wählen.');
        if (!a.roofCovering) e.push('Bitte die Dacheindeckung wählen.');
        if (!a.roofAge) e.push('Bitte das Alter des Dachs angeben.');
        if (a.roofAge === 'alt' && !a.roofRenovation) e.push('Bitte angeben, ob eine Dachsanierung ansteht.');
        if (!a.obstacles) e.push('Bitte angeben, ob es Hindernisse auf dem Dach gibt.');
        if (!a.faces.length || a.faces.some((f) => f.width < 2 || f.length < 2)) e.push('Bitte die Maße jeder Dachfläche angeben (mind. 2 m).');
        if (analysis && analysis.best.modules === 0) e.push('Auf den angegebenen Flächen ist leider kein Platz für Module – bitte Maße prüfen.');
        break;
      case 'strom':
        if (!a.consumptionSource) e.push('Bitte angeben, ob Sie Ihren Verbrauch kennen.');
        if (a.consumptionSource === 'rechnung' && a.consumptionKwh < 500) e.push('Bitte den Jahresverbrauch laut Stromrechnung eingeben.');
        if (!a.meterCabinet) e.push('Bitte den Zählerschrank einschätzen.');
        break;
      case 'auto':
        if (!a.car.status) e.push('Bitte angeben, ob das E-Auto schon vorhanden ist.');
        if (!a.car.modelId) e.push('Bitte das Fahrzeug auswählen.');
        break;
      case 'fotos':
        for (const f of [photos.roof, photos.meter]) if (f && f.size > MAX_PHOTO_MB * 1024 * 1024) e.push(`Fotos dürfen maximal ${MAX_PHOTO_MB} MB groß sein.`);
        break;
      case 'kontakt':
        e.push(...validateContact(contact));
        if (!consent.privacy) e.push('Bitte der Datenschutzerklärung zustimmen.');
        if (!consent.contact) e.push('Bitte der Kontaktaufnahme zustimmen.');
        break;
    }
    return e;
  }

  function next() {
    const e = validateStep();
    if (e.length) return setErrors(e);
    if (step === 'kontakt') return void submitLead();
    go(steps[idx + 1]);
  }

  async function submitLead() {
    setBusy(true);
    try {
      const fd = new FormData();
      fd.set('answers', JSON.stringify({ ...a, consumptionKwh: consumption }));
      fd.set('contact', JSON.stringify(contact));
      fd.set('consent', JSON.stringify(consent));
      fd.set('website', honeypot);
      fd.set('elapsed', String(Date.now() - startedAt.current));
      if (photos.roof) fd.append('photos', photos.roof);
      if (photos.meter) fd.append('photos', photos.meter);
      const res = await fetch('/api/anfrage', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) return setErrors(data.errors ?? ['Die Anfrage konnte nicht gesendet werden. Bitte später erneut versuchen.']);
      setLead(data);
      setSelected((data.matches as MatchResult[]).slice(0, MAX_PROVIDERS).map((m) => m.providerId));
      go('auswahl');
    } catch {
      setErrors(['Verbindungsfehler. Bitte erneut versuchen.']);
    } finally {
      setBusy(false);
    }
  }

  async function submitSelection() {
    if (!lead) return;
    if (lead.matches.length > 0) {
      if (!selected.length) return setErrors(['Bitte mindestens einen Fachbetrieb auswählen.']);
      if (!consent.providers) return setErrors(['Bitte der Weitergabe an die ausgewählten Betriebe zustimmen.']);
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/anfrage/${lead.id}/freigabe`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: lead.token, providerIds: lead.matches.length ? selected : [] }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        return setErrors(d.errors ?? ['Die Auswahl konnte nicht gespeichert werden.']);
      }
      go('danke');
    } finally {
      setBusy(false);
    }
  }

  function updateFace(i: number, patch: Partial<RoofFace>) {
    set({ faces: a.faces.map((f, j) => (j === i ? { ...f, ...patch } : f)) });
  }

  const stepTitles: Record<StepId, string> = {
    start: 'Los geht’s', projekt: 'Ihr Vorhaben', dach: 'Ihr Dach', strom: 'Ihr Stromverbrauch', speicher: 'Batteriespeicher',
    auto: 'E-Auto & Wallbox', wuensche: 'Ihre Wünsche an die Module', fotos: 'Fotos (empfohlen)', kontakt: 'Fast geschafft',
    auswahl: 'Passende Fachbetriebe', danke: 'Vielen Dank!',
  };

  return (
    <div ref={topRef} className="card" style={{ scrollMarginTop: 16 }}>
      {step !== 'danke' && step !== 'auswahl' && (
        <>
          <div className="progress" aria-hidden><span style={{ width: `${progress}%` }} /></div>
          <div className="step-label">Schritt {idx + 1} von {questionSteps} · {stepTitles[step]}</div>
        </>
      )}
      <h2>{stepTitles[step]}</h2>

      {errors.length > 0 && (
        <div className="errors" role="alert"><ul>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>
      )}

      {fromPlanner && step === 'start' && (
        <div className="insight">
          <strong>Ihre Planung aus dem 3D-Dachplaner wurde übernommen</strong>
          <span className="small">{fromPlanner.modules} Module ({fromPlanner.module}) · {fromPlanner.kWp.toLocaleString('de-DE')} kWp{fromPlanner.address ? ` · ${fromPlanner.address}` : ''}. Dachmaße und Ausrichtung sind im Schritt „Ihr Dach“ schon eingetragen.</span>
        </div>
      )}
      {step === 'start' && (
        <>
          <div className="field">
            <label htmlFor="plz">Postleitzahl des Gebäudes</label>
            <input id="plz" type="text" inputMode="numeric" maxLength={5} value={a.plz} onChange={(e) => set({ plz: e.target.value.replace(/\D/g, '') })} style={{ maxWidth: 160 }} />
            {isValidPlz(a.plz) && !isInServiceArea(a.plz) && <div className="hint">Diese PLZ liegt außerhalb unseres Gebiets (Dortmund &amp; Umgebung).</div>}
          </div>
          <div className="field">
            <div className="label">Sind Sie Eigentümer der Immobilie?</div>
            <Options value={a.ownership} onChange={(v) => set({ ownership: v })} options={entries(LABELS.ownership)} />
            {a.ownership === 'mfh_etw' && <div className="hint">Bei Eigentümergemeinschaften ist ein Beschluss der WEG nötig.</div>}
          </div>
          <div className="field">
            <div className="label">Wofür interessieren Sie sich?</div>
            <Check checked={a.wants.pv} onChange={(v) => set({ wants: { ...a.wants, pv: v } })}>Photovoltaikanlage</Check>
            <Check checked={a.wants.battery} onChange={(v) => set({ wants: { ...a.wants, battery: v } })}>Batteriespeicher</Check>
            <Check checked={a.wants.wallbox} onChange={(v) => set({ wants: { ...a.wants, wallbox: v } })}>Wallbox für ein E-Auto</Check>
            <Check checked={a.wants.heatpump} onChange={(v) => set({ wants: { ...a.wants, heatpump: v } })}>Wärmepumpe (vorhanden oder geplant)</Check>
          </div>
        </>
      )}

      {step === 'projekt' && (
        <>
          <div className="field">
            <div className="label">Wann möchten Sie umsetzen?</div>
            <Options value={a.timeline} onChange={(v) => set({ timeline: v })} options={entries(LABELS.timeline)} />
          </div>
          <div className="field">
            <div className="label">Wie möchten Sie finanzieren?</div>
            <Options value={a.financing} onChange={(v) => set({ financing: v })} options={entries(LABELS.financing)} />
          </div>
        </>
      )}

      {step === 'dach' && (
        <>
          <div className="field">
            <div className="label">Dachform</div>
            <Options
              value={a.roofShape}
              onChange={(v) => {
                // Flach- und Pultdach haben eine Fläche, Sattel- und Walmdach mehrere.
                const faces = v === 'flachdach' || v === 'pultdach' ? a.faces.slice(0, 1) : a.faces;
                set({ roofShape: v, faces, pitch: v === 'flachdach' ? 0 : a.pitch || 35 });
              }}
              options={entries(LABELS.roofShape)}
            />
          </div>
          <div className="field">
            <div className="label">Dacheindeckung</div>
            <Options value={a.roofCovering} onChange={(v) => set({ roofCovering: v })} options={ROOF_COVERINGS} />
            {a.roofCovering === 'faserzement' && <div className="hint">Ältere Faserzementplatten (vor 1993) können Asbest enthalten. Nicht jeder Betrieb darf darauf montieren.</div>}
          </div>
          <div className="field">
            <div className="label">Alter der Dacheindeckung</div>
            <Options value={a.roofAge} onChange={(v) => set({ roofAge: v })} options={entries(LABELS.roofAge)} />
          </div>
          {a.roofAge === 'alt' && (
            <div className="field">
              <div className="label">Steht eine Dachsanierung an?</div>
              <Options
                value={a.roofRenovation}
                onChange={(v) => set({ roofRenovation: v })}
                options={[{ value: 'geplant', label: 'Ja, geplant' }, { value: 'unklar', label: 'Weiß ich nicht' }, { value: 'nein', label: 'Nein' }]}
              />
              <div className="hint">Eine PV-Anlage hält 25–30 Jahre – das Dach sollte das auch.</div>
            </div>
          )}
          {a.roofShape !== 'flachdach' && (
            <div className="field">
              <label htmlFor="pitch">Dachneigung (ca. in Grad)</label>
              <input id="pitch" type="number" min={5} max={70} value={a.pitch} onChange={(e) => set({ pitch: Number(e.target.value) })} style={{ maxWidth: 160 }} />
            </div>
          )}
          <div className="field">
            <div className="label">Hindernisse auf den Dachflächen</div>
            <Options value={a.obstacles} onChange={(v) => set({ obstacles: v })} options={entries(LABELS.obstacles)} />
          </div>

          <div className="field">
            <div className="label">Maße der Dachflächen, die belegt werden sollen</div>
            <div className="hint" style={{ marginBottom: 6 }}>
              Lieber anschaulich? <a href="/dachplaner">Dach im 3D-Planer vermessen und Module platzieren →</a>
            </div>
            <div className="hint" style={{ marginBottom: 10 }}>
              {a.roofShape === 'flachdach'
                ? 'Länge und Breite der Dachfläche. Tipp: Im Online-Kartendienst mit dem Messwerkzeug ermitteln.'
                : 'Breite = Länge der Traufe (Dachrinne), Länge = vom First bis zur Traufe. Tipp: Dachziegel zählen × ca. 30–33 cm.'}
            </div>
            {a.faces.map((f, i) => (
              <div className="face" key={i}>
                <div className="row">
                  <div>
                    <label className="small" htmlFor={`w${i}`}>Breite (m)</label>
                    <input id={`w${i}`} type="number" step="0.1" min={0} value={f.width || ''} onChange={(e) => updateFace(i, { width: Number(e.target.value) })} />
                  </div>
                  <div>
                    <label className="small" htmlFor={`l${i}`}>{a.roofShape === 'flachdach' ? 'Tiefe (m)' : 'Länge First–Traufe (m)'}</label>
                    <input id={`l${i}`} type="number" step="0.1" min={0} value={f.length || ''} onChange={(e) => updateFace(i, { length: Number(e.target.value) })} />
                  </div>
                  {a.roofShape !== 'flachdach' && (
                    <div>
                      <label className="small" htmlFor={`o${i}`}>Ausrichtung</label>
                      <select id={`o${i}`} value={f.orientation} onChange={(e) => updateFace(i, { orientation: e.target.value as RoofFace['orientation'] })}>
                        {ORIENTATIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                      </select>
                    </div>
                  )}
                </div>
                {a.faces.length > 1 && (
                  <button type="button" className="btn secondary small" style={{ marginTop: 10 }} onClick={() => set({ faces: a.faces.filter((_, j) => j !== i) })}>Fläche entfernen</button>
                )}
              </div>
            ))}
            {(a.roofShape === 'satteldach' || a.roofShape === 'walmdach' || !a.roofShape) && a.faces.length < 4 && (
              <button type="button" className="btn secondary small" onClick={() => set({ faces: [...a.faces, { width: a.faces[0]?.width || 10, length: a.faces[0]?.length || 6, orientation: 'N' }] })}>
                + Weitere Dachfläche
              </button>
            )}
          </div>

          {analysis && analysis.best.modules > 0 && (
            <div className="insight">
              <strong>Zwischenergebnis: Welches Modulformat passt am besten?</strong>
              <table className="formats">
                <thead><tr><th>Format</th><th>Module</th><th>Leistung</th></tr></thead>
                <tbody>
                  {analysis.perFormat.map((r) => (
                    <tr key={r.format} className={r.format === analysis.best.format ? 'best' : ''}>
                      <td>{MODULE_FORMATS[r.format].label}<div className="small muted">{MODULE_FORMATS[r.format].hint}</div></td>
                      <td>{r.modules}</td>
                      <td>{num(r.kWp, 1)} kWp</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="small muted" style={{ marginTop: 8 }}>
                Mit {MODULE_FORMATS[analysis.best.format].label}-Modulen holen Sie am meisten aus Ihrem Dach. Nicht jeder Betrieb hat jedes Format im Programm –
                genau das berücksichtigen wir bei der Auswahl.
              </p>
            </div>
          )}
        </>
      )}

      {step === 'strom' && (
        <>
          <div className="field">
            <div className="label">Kennen Sie Ihren Jahresstromverbrauch?</div>
            <Options
              value={a.consumptionSource}
              onChange={(v) => set({ consumptionSource: v })}
              options={[{ value: 'rechnung', label: 'Ja, laut Stromrechnung' }, { value: 'schaetzung', label: 'Nein, bitte schätzen' }]}
            />
          </div>
          {a.consumptionSource === 'rechnung' && (
            <div className="field">
              <label htmlFor="kwh">Jahresverbrauch (kWh)</label>
              <input id="kwh" type="number" min={0} step={100} value={a.consumptionKwh || ''} onChange={(e) => set({ consumptionKwh: Number(e.target.value) })} style={{ maxWidth: 200 }} />
            </div>
          )}
          {a.consumptionSource === 'schaetzung' && (
            <div className="field">
              <label htmlFor="persons">Personen im Haushalt</label>
              <input id="persons" type="number" min={1} max={10} value={a.persons} onChange={(e) => set({ persons: Number(e.target.value) })} style={{ maxWidth: 120 }} />
              <div className="hint">Geschätzt: ca. {num(consumption)} kWh pro Jahr {a.wants.heatpump || a.wants.wallbox ? '(inkl. Wärmepumpe/E-Auto)' : ''}</div>
            </div>
          )}
          <div className="field">
            <label htmlFor="price">Aktueller Strompreis (ct/kWh)</label>
            <input id="price" type="number" min={10} max={80} value={a.electricityPriceCt} onChange={(e) => set({ electricityPriceCt: Number(e.target.value) })} style={{ maxWidth: 160 }} />
          </div>
          <div className="field">
            <div className="label">Zählerschrank</div>
            <Options
              value={a.meterCabinet}
              onChange={(v) => set({ meterCabinet: v })}
              options={[
                { value: 'neu', label: 'Modern', hint: 'Hutschienen, FI-Schalter, Platz frei' },
                { value: 'alt', label: 'Älter', hint: 'Schraubsicherungen, wenig Platz' },
                { value: 'unbekannt', label: 'Weiß ich nicht' },
              ]}
            />
            <div className="hint">Ein alter Zählerschrank muss oft erneuert werden (ca. 1.500–3.000 €).</div>
          </div>
          {estimate && (
            <div className="insight">
              <strong>Zwischenergebnis Ihrer Anlage</strong>
              <div className="kpis">
                <div className="kpi"><b>{num(estimate.kWp, 1)} kWp</b><span>Anlagenleistung</span></div>
                <div className="kpi"><b>{num(estimate.yieldKwh)} kWh</b><span>Ertrag pro Jahr</span></div>
                <div className="kpi"><b>{estimate.autarkyPercent} %</b><span>Unabhängigkeit{a.wants.battery ? ' mit Speicher' : ''}</span></div>
                <div className="kpi"><b>{eur(estimate.savingsEurYear)}</b><span>Ersparnis pro Jahr</span></div>
              </div>
              <p className="small muted">Grobe Schätzung für Dortmund. Die genaue Auslegung macht der Fachbetrieb vor Ort.</p>
            </div>
          )}
        </>
      )}

      {step === 'speicher' && (
        <>
          <div className="field">
            <div className="label">Soll der Speicher bei Stromausfall einspringen?</div>
            <Options value={a.battery.backup} onChange={(v) => set({ battery: { ...a.battery, backup: v } })} options={BACKUP_LEVELS} />
          </div>
          <div className="field">
            <div className="label">Zelltechnologie</div>
            <Options
              value={a.battery.chemistry}
              onChange={(v) => set({ battery: { ...a.battery, chemistry: v } })}
              options={[
                { value: 'lfp', label: 'LFP bevorzugt', hint: 'Lithium-Eisenphosphat: langlebig, sehr sicher' },
                { value: 'egal', label: 'Egal / Beratung' },
              ]}
            />
          </div>
          <Check checked={a.battery.expandable} onChange={(v) => set({ battery: { ...a.battery, expandable: v } })}>
            Speicher soll später erweiterbar sein (z. B. bei Wärmepumpe oder E-Auto)
          </Check>
          <div className="insight">
            <strong>Empfohlene Speichergröße: ca. {suggestBatteryKwh(estimate?.kWp ?? 8, consumption)} kWh</strong>
            <span className="small muted">Faustregel: ca. 1 kWh je 1.000 kWh Jahresverbrauch, höchstens so groß wie die Anlage in kWp.</span>
          </div>
        </>
      )}

      {step === 'auto' && (
        <>
          <div className="field">
            <div className="label">Ist das E-Auto schon da?</div>
            <Options
              value={a.car.status}
              onChange={(v) => set({ car: { ...a.car, status: v } })}
              options={[{ value: 'vorhanden', label: 'Ja, vorhanden' }, { value: 'geplant', label: 'Kauf geplant' }]}
            />
          </div>
          <div className="field">
            <label htmlFor="car">Fahrzeug</label>
            <select id="car" value={a.car.modelId} onChange={(e) => set({ car: { ...a.car, modelId: e.target.value } })}>
              <option value="">Bitte wählen …</option>
              {CARS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </select>
          </div>
          {car && (
            <div className="insight">
              <strong>
                {car.label}: lädt {car.phases === 1 ? 'einphasig' : 'dreiphasig'} mit bis zu {num(car.acKw, 1)} kW (AC)
              </strong>
              <span className="small">
                {car.acKw >= 22
                  ? 'Eine 22-kW-Wallbox lohnt sich (genehmigungspflichtig beim Netzbetreiber).'
                  : car.phases === 1
                    ? 'Wichtig fürs Laden mit PV-Strom: eine Wallbox mit 1/3-Phasen-Umschaltung, damit schon ab ca. 1,4 kW Überschuss geladen wird.'
                    : 'Eine 11-kW-Wallbox reicht völlig aus (beim Netzbetreiber nur anmeldepflichtig).'}
                {car.note ? ` ${car.note}.` : ''}
              </span>
            </div>
          )}
          <Check checked={a.car.pvSurplus} onChange={(v) => set({ car: { ...a.car, pvSurplus: v } })}>Mit PV-Überschuss laden (Sonnenstrom ins Auto)</Check>
          <Check checked={a.car.companyCar} onChange={(v) => set({ car: { ...a.car, companyCar: v } })}>Dienstwagen – Ladestrom soll mit dem Arbeitgeber abgerechnet werden (eichrechtskonform)</Check>
          {car && car.v2h !== 'nein' && (
            <Check checked={a.car.bidirectional} onChange={(v) => set({ car: { ...a.car, bidirectional: v } })}>
              Bidirektionales Laden: Das Auto soll abends das Haus mit Strom versorgen
            </Check>
          )}
          {car && car.v2h === 'nein' && <p className="small muted">Bidirektionales Laden (Auto versorgt das Haus) ist mit diesem Fahrzeug derzeit nicht möglich.</p>}
        </>
      )}

      {step === 'wuensche' && (
        <>
          <p className="muted">Optional – nur ankreuzen, was Ihnen wichtig ist.</p>
          <Check checked={a.modules.fullBlack} onChange={(v) => set({ modules: { ...a.modules, fullBlack: v } })}>Full-Black-Module (komplett schwarze Optik)</Check>
          <Check checked={a.modules.glassGlass} onChange={(v) => set({ modules: { ...a.modules, glassGlass: v } })}>Glas-Glas-Module (besonders langlebig, oft 30 Jahre Garantie)</Check>
          <Check checked={a.modules.europe} onChange={(v) => set({ modules: { ...a.modules, europe: v } })}>Module aus europäischer Fertigung</Check>
        </>
      )}

      {step === 'fotos' && (
        <>
          <p>
            Mit Fotos können die Betriebe Ihr Projekt viel genauer einschätzen. Anfragen mit Fotos werden erfahrungsgemäß schneller und mit
            verbindlicheren Angeboten beantwortet.
          </p>
          <div className="field">
            <label htmlFor="roof">Foto vom Dach (von der Straße oder aus dem Garten)</label>
            <input id="roof" type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => setPhotos({ ...photos, roof: e.target.files?.[0] ?? null })} />
          </div>
          <div className="field">
            <label htmlFor="meter">Foto vom geöffneten Zählerschrank</label>
            <input id="meter" type="file" accept="image/jpeg,image/png,image/webp,image/heic" onChange={(e) => setPhotos({ ...photos, meter: e.target.files?.[0] ?? null })} />
            <div className="hint">JPG, PNG, WebP oder HEIC, max. {MAX_PHOTO_MB} MB je Foto.</div>
          </div>
        </>
      )}

      {step === 'kontakt' && (
        <>
          <div className="insight">
            {previewCount === null ? (
              <strong>Wir prüfen die Betriebe in Ihrer Region …</strong>
            ) : previewCount > 0 ? (
              <strong>{previewCount} {previewCount === 1 ? 'Fachbetrieb passt' : 'Fachbetriebe passen'} zu Ihren Angaben.</strong>
            ) : (
              <strong>Für Ihre Kombination prüfen wir die Betriebe persönlich.</strong>
            )}
            <span className="small muted">Nach Eingabe Ihrer Kontaktdaten sehen Sie, welche Betriebe das sind. Sie entscheiden, wer Ihre Anfrage erhält.</span>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="fn">Vorname</label><input id="fn" type="text" autoComplete="given-name" value={contact.firstName} onChange={(e) => setContact({ ...contact, firstName: e.target.value })} /></div>
            <div className="field"><label htmlFor="ln">Nachname</label><input id="ln" type="text" autoComplete="family-name" value={contact.lastName} onChange={(e) => setContact({ ...contact, lastName: e.target.value })} /></div>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="em">E-Mail</label><input id="em" type="email" autoComplete="email" value={contact.email} onChange={(e) => setContact({ ...contact, email: e.target.value })} /></div>
            <div className="field"><label htmlFor="ph">Telefon</label><input id="ph" type="tel" autoComplete="tel" value={contact.phone} onChange={(e) => setContact({ ...contact, phone: e.target.value })} /></div>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="st">Straße und Hausnummer <span className="muted small">(optional)</span></label><input id="st" type="text" autoComplete="street-address" value={contact.street} onChange={(e) => setContact({ ...contact, street: e.target.value })} /></div>
            <div className="field"><label htmlFor="ci">Ort <span className="muted small">(optional)</span></label><input id="ci" type="text" autoComplete="address-level2" value={contact.city} onChange={(e) => setContact({ ...contact, city: e.target.value })} /></div>
          </div>
          <div className="field">
            <div className="label">Wann sind Sie am besten erreichbar?</div>
            <Options
              value={contact.callbackTime}
              onChange={(v) => setContact({ ...contact, callbackTime: v })}
              options={[{ value: 'vormittags', label: 'Vormittags' }, { value: 'nachmittags', label: 'Nachmittags' }, { value: 'abends', label: 'Abends' }, { value: 'egal', label: 'Egal' }]}
            />
          </div>
          <div className="field">
            <label htmlFor="msg">Noch etwas, das die Betriebe wissen sollten? <span className="muted small">(optional)</span></label>
            <textarea id="msg" value={contact.message} onChange={(e) => setContact({ ...contact, message: e.target.value })} />
          </div>
          <div className="hp" aria-hidden>
            <label htmlFor="website">Website</label>
            <input id="website" type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </div>
          <Check checked={consent.privacy} onChange={(v) => setConsent({ ...consent, privacy: v })}>
            {CONSENT_PRIVACY} <a href="/datenschutz" target="_blank">Datenschutzerklärung</a>
          </Check>
          <Check checked={consent.contact} onChange={(v) => setConsent({ ...consent, contact: v })}>{CONSENT_CONTACT}</Check>
        </>
      )}

      {step === 'auswahl' && lead && (
        <>
          {lead.matches.length > 0 ? (
            <>
              <p>
                Diese Betriebe erfüllen alle Ihre Anforderungen. Wählen Sie bis zu {MAX_PROVIDERS} aus, die Ihre Anfrage erhalten sollen.
              </p>
              {lead.matches.map((m) => {
                const on = selected.includes(m.providerId);
                return (
                  <label key={m.providerId} className={`match ${on ? 'selected' : ''}`}>
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) =>
                        setSelected((s) => (e.target.checked ? (s.length < MAX_PROVIDERS ? [...s, m.providerId] : s) : s.filter((x) => x !== m.providerId)))
                      }
                    />
                    <div>
                      <h3 style={{ margin: 0 }}>{m.name}</h3>
                      <div className="small muted">
                        {m.city} · Übereinstimmung {m.score} %{m.kWpWithProvider > 0 ? ` · bis ${num(m.kWpWithProvider, 1)} kWp auf Ihrem Dach` : ''}
                      </div>
                      <ul>
                        {m.criteria.filter((c) => !c.hard || c.label.startsWith('Modulsortiment')).map((c) => (
                          <li key={c.label} className={c.met ? '' : 'miss'}>{c.label}</li>
                        ))}
                      </ul>
                    </div>
                  </label>
                );
              })}
              <p className="small muted">{RANKING_NOTICE}</p>
              <Check checked={consent.providers} onChange={(v) => setConsent({ ...consent, providers: v })}>{CONSENT_PROVIDERS}</Check>
            </>
          ) : (
            <p>
              Für Ihre Anforderungen haben wir gerade keinen Betrieb, der alles abdeckt. Wir prüfen Ihre Anfrage persönlich und melden uns
              innerhalb von zwei Werktagen bei Ihnen.
            </p>
          )}
        </>
      )}

      {step === 'danke' && (
        <>
          <p>Ihre Anfrage ist bei uns eingegangen.</p>
          {selected.length > 0 && lead?.matches.length ? (
            <p>Die ausgewählten Fachbetriebe melden sich in den nächsten Tagen bei Ihnen. Halten Sie gern Ihre Stromrechnung bereit.</p>
          ) : (
            <p>Wir melden uns persönlich bei Ihnen.</p>
          )}
        </>
      )}

      {step !== 'danke' && (
        <div className="actions">
          {idx > 0 && step !== 'auswahl' ? (
            <button type="button" className="btn secondary" onClick={() => go(steps[idx - 1])}>Zurück</button>
          ) : <span />}
          {step === 'auswahl' ? (
            <button type="button" className="btn" disabled={busy} onClick={submitSelection}>
              {lead && lead.matches.length > 0 ? 'Anfrage an Auswahl senden' : 'Fertig'}
            </button>
          ) : (
            <button type="button" className="btn" disabled={busy} onClick={next}>
              {step === 'kontakt' ? (busy ? 'Wird gesendet …' : 'Passende Betriebe anzeigen') : 'Weiter'}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
