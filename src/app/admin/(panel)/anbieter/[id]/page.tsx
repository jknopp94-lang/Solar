import Link from 'next/link';
import { notFound } from 'next/navigation';
import { BACKUP_LEVELS, MODULE_FORMATS, ROOF_COVERINGS } from '@/lib/catalog';
import { getProvider } from '@/lib/db';
import type { ModuleFormat, Provider } from '@/lib/types';
import { deleteProviderAction, saveProviderAction } from '../../../actions';

const EMPTY: Omit<Provider, 'id'> = {
  name: '', contactName: '', email: '', phone: '', website: '', city: '', plzPrefixes: [], leadPrice: 50, maxLeadsPerMonth: 0, active: true, notes: '',
  caps: {
    services: { pv: true, battery: false, wallbox: false, heatpump: false, roofRenovation: false },
    mounting: { pitched: true, flat: false, coverings: ['ziegel', 'beton'] },
    modules: { formats: ['standard'], fullBlack: false, glassGlass: false, europe: false, brands: '' },
    battery: { chemistries: [], backup: ['keine'], expandable: false, brands: '' },
    wallbox: { maxKw: 11, pvSurplus: false, phaseSwitching: false, bidirectional: false, eichrecht: false, brands: '' },
    financing: { kauf: true, kredit: false, miete: false },
  },
};

function Box({ name, label, checked, value }: { name: string; label: string; checked: boolean; value?: string }) {
  return <label><input type="checkbox" name={name} value={value ?? 'on'} defaultChecked={checked} /> {label}</label>;
}

export default async function ProviderEdit({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ gespeichert?: string }> }) {
  const { id } = await params;
  const { gespeichert } = await searchParams;
  const isNew = id === 'neu';
  const found = isNew ? null : getProvider(Number(id));
  if (!isNew && !found) notFound();
  const p = found ?? { ...EMPTY, id: 0 };
  const c = p.caps;

  return (
    <>
      <p><Link href="/admin/anbieter">← Alle Anbieter</Link></p>
      <h1 style={{ fontSize: '1.5rem' }}>{isNew ? 'Neuer Anbieter' : p.name}</h1>
      {gespeichert && <div className="notice">Gespeichert.</div>}
      <form action={saveProviderAction}>
        <input type="hidden" name="id" value={p.id} />
        <fieldset>
          <legend>Stammdaten</legend>
          <div className="row">
            <div className="field"><label htmlFor="name">Firmenname</label><input id="name" name="name" type="text" required defaultValue={p.name} /></div>
            <div className="field"><label htmlFor="city">Ort</label><input id="city" name="city" type="text" defaultValue={p.city} /></div>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="cn">Ansprechpartner</label><input id="cn" name="contactName" type="text" defaultValue={p.contactName} /></div>
            <div className="field"><label htmlFor="em">E-Mail (Lead-Versand)</label><input id="em" name="email" type="email" defaultValue={p.email} /></div>
            <div className="field"><label htmlFor="ph">Telefon</label><input id="ph" name="phone" type="tel" defaultValue={p.phone} /></div>
          </div>
          <div className="field"><label htmlFor="web">Website</label><input id="web" name="website" type="text" defaultValue={p.website} /></div>
          <div className="field">
            <label htmlFor="plz">Einzugsgebiet: PLZ oder PLZ-Anfänge</label>
            <input id="plz" name="plz" type="text" defaultValue={p.plzPrefixes.join(', ')} placeholder="z. B. 441, 442, 59423" />
            <div className="hint">Kommagetrennt. „441“ deckt alle PLZ ab, die mit 441 beginnen.</div>
          </div>
          <div className="row">
            <div className="field"><label htmlFor="lp">Lead-Preis (€, Qualität A)</label><input id="lp" name="leadPrice" type="number" min={0} step={1} defaultValue={p.leadPrice} /></div>
            <div className="field"><label htmlFor="ml">Max. Leads pro Monat (0 = unbegrenzt)</label><input id="ml" name="maxLeads" type="number" min={0} step={1} defaultValue={p.maxLeadsPerMonth} /></div>
          </div>
          <div className="checks-inline"><Box name="active" label="Aktiv (wird Kunden vorgeschlagen)" checked={p.active} /></div>
        </fieldset>

        <fieldset>
          <legend>Leistungen</legend>
          <div className="checks-inline">
            <Box name="svc_pv" label="PV-Anlagen" checked={c.services.pv} />
            <Box name="svc_battery" label="Batteriespeicher" checked={c.services.battery} />
            <Box name="svc_wallbox" label="Wallboxen" checked={c.services.wallbox} />
            <Box name="svc_heatpump" label="Wärmepumpen" checked={c.services.heatpump} />
            <Box name="svc_roof" label="Dachsanierung" checked={c.services.roofRenovation} />
          </div>
        </fieldset>

        <fieldset>
          <legend>Montage</legend>
          <div className="checks-inline" style={{ marginBottom: 10 }}>
            <Box name="mnt_pitched" label="Steildach" checked={c.mounting.pitched} />
            <Box name="mnt_flat" label="Flachdach" checked={c.mounting.flat} />
          </div>
          <div className="checks-inline">
            {ROOF_COVERINGS.map((r) => <Box key={r.value} name="coverings" value={r.value} label={r.label} checked={c.mounting.coverings.includes(r.value)} />)}
          </div>
        </fieldset>

        <fieldset>
          <legend>Module</legend>
          <div className="checks-inline" style={{ marginBottom: 10 }}>
            {(Object.keys(MODULE_FORMATS) as ModuleFormat[]).map((f) => (
              <Box key={f} name="formats" value={f} label={`${MODULE_FORMATS[f].label} (${MODULE_FORMATS[f].hint.split(' – ')[0]})`} checked={c.modules.formats.includes(f)} />
            ))}
          </div>
          <div className="checks-inline" style={{ marginBottom: 10 }}>
            <Box name="mod_fullblack" label="Full-Black" checked={c.modules.fullBlack} />
            <Box name="mod_glass" label="Glas-Glas" checked={c.modules.glassGlass} />
            <Box name="mod_europe" label="EU-Fertigung" checked={c.modules.europe} />
          </div>
          <div className="field"><label htmlFor="mb">Hersteller (Info)</label><input id="mb" name="mod_brands" type="text" defaultValue={c.modules.brands} /></div>
        </fieldset>

        <fieldset>
          <legend>Speicher</legend>
          <div className="checks-inline" style={{ marginBottom: 10 }}>
            <Box name="chem" value="lfp" label="LFP" checked={c.battery.chemistries.includes('lfp')} />
            <Box name="chem" value="nmc" label="NMC" checked={c.battery.chemistries.includes('nmc')} />
            <Box name="bat_expandable" label="Erweiterbar" checked={c.battery.expandable} />
          </div>
          <div className="checks-inline" style={{ marginBottom: 10 }}>
            {BACKUP_LEVELS.map((b) => <Box key={b.value} name="backup" value={b.value} label={b.label} checked={c.battery.backup.includes(b.value)} />)}
          </div>
          <div className="field"><label htmlFor="bb">Hersteller (Info)</label><input id="bb" name="bat_brands" type="text" defaultValue={c.battery.brands} /></div>
        </fieldset>

        <fieldset>
          <legend>Wallbox</legend>
          <div className="checks-inline" style={{ marginBottom: 10 }}>
            <label>Max. Leistung <select name="wb_kw" defaultValue={String(c.wallbox.maxKw)} style={{ width: 'auto' }}><option value="11">11 kW</option><option value="22">22 kW</option></select></label>
            <Box name="wb_surplus" label="PV-Überschussladen" checked={c.wallbox.pvSurplus} />
            <Box name="wb_phase" label="1/3-Phasen-Umschaltung" checked={c.wallbox.phaseSwitching} />
            <Box name="wb_bidi" label="Bidirektional" checked={c.wallbox.bidirectional} />
            <Box name="wb_eich" label="Eichrechtskonform" checked={c.wallbox.eichrecht} />
          </div>
          <div className="field"><label htmlFor="wbb">Hersteller (Info)</label><input id="wbb" name="wb_brands" type="text" defaultValue={c.wallbox.brands} /></div>
        </fieldset>

        <fieldset>
          <legend>Finanzierung</legend>
          <div className="checks-inline">
            <Box name="fin_kauf" label="Kauf" checked={c.financing.kauf} />
            <Box name="fin_kredit" label="Finanzierung/Kredit" checked={c.financing.kredit} />
            <Box name="fin_miete" label="Miete/Pacht" checked={c.financing.miete} />
          </div>
        </fieldset>

        <div className="field"><label htmlFor="notes">Interne Notizen</label><textarea id="notes" name="notes" defaultValue={p.notes} /></div>
        <button className="btn">Speichern</button>
      </form>

      {!isNew && (
        <form action={deleteProviderAction} className="inline-form" style={{ marginTop: 24 }}>
          <input type="hidden" name="id" value={p.id} />
          <label className="small"><input type="checkbox" required /> Löschen bestätigen</label>
          <button className="btn danger small">Anbieter löschen</button>
          <span className="small muted">Mit Verkaufshistorie wird er nur deaktiviert.</span>
        </form>
      )}
    </>
  );
}
