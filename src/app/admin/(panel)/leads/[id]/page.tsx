import Link from 'next/link';
import { notFound } from 'next/navigation';
import { LABELS, MODULE_FORMATS } from '@/lib/catalog';
import { getLead, listProviders, listSales } from '@/lib/db';
import { dateTime, eur, num } from '@/lib/format';
import { leadSummary } from '@/lib/leadText';
import { cancelLeadSale, removeLead, saveLeadNotes, sellLead, setLeadStatus } from '../../../actions';

const GRADE_FACTOR = { A: 1, B: 0.8, C: 0.6 } as const;

export default async function LeadDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const lead = getLead(id);
  if (!lead) notFound();
  const sales = listSales(id);
  const providers = new Map(listProviders().map((p) => [p.id, p]));
  const a = lead.answers;
  const c = lead.contact;
  const summary = leadSummary(lead);
  const consented = new Map(lead.consent.providers.map((p) => [p.id, p]));

  return (
    <>
      <p><Link href="/admin">← Alle Leads</Link></p>
      <h1 style={{ fontSize: '1.6rem' }}>
        {c.firstName} {c.lastName} <span className={`badge ${lead.grade}`}>{lead.grade} · {lead.score}</span>
      </h1>
      <p className="muted">Eingang {dateTime(lead.createdAt)} · PLZ {lead.plz} · Status: <b>{lead.status}</b></p>

      <div className="grid-2">
        <div className="card">
          <h2>Kontakt</h2>
          <dl className="kv">
            <dt>E-Mail</dt><dd><a href={`mailto:${c.email}`}>{c.email}</a></dd>
            <dt>Telefon</dt><dd><a href={`tel:${c.phone}`}>{c.phone}</a></dd>
            <dt>Adresse</dt><dd>{[c.street, `${lead.plz} ${c.city}`].filter(Boolean).join(', ')}</dd>
            <dt>Erreichbar</dt><dd>{c.callbackTime || '–'}</dd>
            <dt>Eigentum</dt><dd>{a.ownership ? LABELS.ownership[a.ownership] : '–'}</dd>
            <dt>Zeitplan</dt><dd>{a.timeline ? LABELS.timeline[a.timeline] : '–'}</dd>
            <dt>Finanzierung</dt><dd>{a.financing ? LABELS.financing[a.financing] : '–'}</dd>
          </dl>
          {c.message && <div className="notice small">{c.message}</div>}
        </div>

        <div className="card">
          <h2>Anlage (Schätzung)</h2>
          {lead.estimate ? (
            <div className="kpis">
              <div className="kpi"><b>{num(lead.estimate.kWp, 1)} kWp</b><span>Leistung</span></div>
              <div className="kpi"><b>{num(lead.estimate.yieldKwh)} kWh</b><span>Ertrag/Jahr</span></div>
              <div className="kpi"><b>{eur(lead.estimate.costMin)}–{eur(lead.estimate.costMax)}</b><span>Investition</span></div>
              <div className="kpi"><b>{lead.estimate.batteryKwh ? `${lead.estimate.batteryKwh} kWh` : '–'}</b><span>Speicher</span></div>
            </div>
          ) : <p className="muted">Keine PV-Anlage angefragt.</p>}
          {lead.analysis && (
            <table className="formats">
              <tbody>
                {lead.analysis.perFormat.map((r) => (
                  <tr key={r.format} className={r.format === lead.analysis!.best.format ? 'best' : ''}>
                    <td>{MODULE_FORMATS[r.format].label}</td><td>{r.modules} Module</td><td>{num(r.kWp, 1)} kWp</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {lead.photos.length > 0 && (
        <div className="card" style={{ marginTop: 16 }}>
          <h2>Fotos</h2>
          <div className="photos">
            {lead.photos.map((f) => (
              <a key={f} href={`/admin/foto/${lead.id}/${f}`} target="_blank">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/admin/foto/${lead.id}/${f}`} alt="Kundenfoto" />
              </a>
            ))}
          </div>
        </div>
      )}

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Passende Anbieter &amp; Verkauf</h2>
        <p className="small muted">
          Verkauf nur an Anbieter, für die der Kunde die Weitergabe freigegeben hat. Preisvorschlag = Lead-Preis × Qualitätsfaktor ({lead.grade}: {GRADE_FACTOR[lead.grade]}).
        </p>
        {lead.matches.length === 0 && <p>Kein Anbieter erfüllte alle Pflichtkriterien – Lead manuell prüfen.</p>}
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Anbieter</th><th>Match</th><th>Freigabe</th><th>Verkauf</th></tr></thead>
            <tbody>
              {lead.matches.map((m) => {
                const p = providers.get(m.providerId);
                const consent = consented.get(m.providerId);
                const sale = sales.find((s) => s.providerId === m.providerId);
                const suggested = Math.round((p?.leadPrice ?? 0) * GRADE_FACTOR[lead.grade]);
                const mail = p?.email
                  ? `mailto:${p.email}?subject=${encodeURIComponent(`Neue Anfrage ${lead.plz} – ${c.lastName}`)}&body=${encodeURIComponent(summary)}`
                  : null;
                return (
                  <tr key={m.providerId}>
                    <td>
                      {p ? <Link href={`/admin/anbieter/${p.id}`}>{m.name}</Link> : m.name}
                      <div className="small muted">{m.criteria.filter((x) => !x.hard && !x.met).map((x) => `fehlt: ${x.label}`).join(' · ')}</div>
                    </td>
                    <td>{m.score} %</td>
                    <td>{consent ? <>✓ <span className="small muted">{dateTime(consent.at)}</span></> : <span className="muted">keine</span>}</td>
                    <td>
                      {sale && sale.status === 'verkauft' ? (
                        <form action={cancelLeadSale} className="inline-form">
                          <input type="hidden" name="id" value={lead.id} />
                          <input type="hidden" name="saleId" value={sale.id} />
                          <span>Verkauft für {eur(sale.price)}</span>
                          {mail && <a className="btn secondary small" href={mail}>Lead per E-Mail senden</a>}
                          <button className="btn danger small">Stornieren</button>
                        </form>
                      ) : consent ? (
                        <form action={sellLead} className="inline-form">
                          <input type="hidden" name="id" value={lead.id} />
                          <input type="hidden" name="providerId" value={m.providerId} />
                          <input type="number" name="price" min={0} step={1} defaultValue={sale?.price ?? suggested} aria-label="Preis in Euro" /> €
                          <button className="btn small">Als verkauft markieren</button>
                        </form>
                      ) : (
                        <span className="muted small">nicht freigegeben</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Bearbeitung</h2>
          <form action={setLeadStatus} className="inline-form" style={{ marginBottom: 16 }}>
            <input type="hidden" name="id" value={lead.id} />
            <select key={lead.status} name="status" defaultValue={lead.status} style={{ width: 'auto' }}>
              <option value="neu">neu</option>
              <option value="geprueft">geprüft</option>
              <option value="verkauft">verkauft</option>
              <option value="abgelehnt">abgelehnt</option>
            </select>
            <button className="btn secondary small">Status setzen</button>
          </form>
          <form action={saveLeadNotes}>
            <input type="hidden" name="id" value={lead.id} />
            <div className="field">
              <label htmlFor="notes">Interne Notizen</label>
              <textarea id="notes" name="notes" defaultValue={lead.notes} />
            </div>
            <button className="btn secondary small">Notizen speichern</button>
          </form>
        </div>
        <div className="card">
          <h2>Qualitätsbewertung</h2>
          <ul className="small">{lead.scoreDetail.reasons.map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="small muted">
            Einwilligungen (Textversion {lead.consent.textVersion}): Datenschutz {dateTime(lead.consent.privacyAt)}, Kontakt {dateTime(lead.consent.contactAt)}.
          </p>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Zusammenfassung für den Anbieter</h2>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: '0.85rem', margin: 0 }}>{summary}</pre>
      </div>

      <form action={removeLead} className="inline-form" style={{ marginTop: 24 }}>
        <input type="hidden" name="id" value={lead.id} />
        <label className="small"><input type="checkbox" required /> Löschen bestätigen</label>
        <button className="btn danger small">Lead inkl. Fotos endgültig löschen (z. B. bei Widerruf)</button>
      </form>
    </>
  );
}
