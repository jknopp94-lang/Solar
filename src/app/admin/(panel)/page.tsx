import Link from 'next/link';
import { listLeads, stats } from '@/lib/db';
import { dateTime, eur, num } from '@/lib/format';

const FILTERS = [
  { value: '', label: 'Alle' },
  { value: 'neu', label: 'Neu' },
  { value: 'geprueft', label: 'Geprüft' },
  { value: 'verkauft', label: 'Verkauft' },
  { value: 'abgelehnt', label: 'Abgelehnt' },
];

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = '' } = await searchParams;
  const s = stats();
  const leads = listLeads({ status: status || undefined });

  return (
    <>
      <div className="kpis">
        <div className="kpi"><b>{s.leadsNew}</b><span>Neue Leads</span></div>
        <div className="kpi"><b>{s.leadsMonth}</b><span>Leads diesen Monat</span></div>
        <div className="kpi"><b>{eur(s.revenueMonth)}</b><span>Umsatz diesen Monat</span></div>
        <div className="kpi"><b>{eur(s.revenueTotal)}</b><span>Umsatz gesamt</span></div>
        <div className="kpi"><b>{s.providersActive}</b><span>Aktive Anbieter</span></div>
      </div>

      <h1 style={{ fontSize: '1.5rem', marginTop: 24 }}>Leads</h1>
      <div className="filters">
        {FILTERS.map((f) => (
          <Link key={f.value} href={f.value ? `/admin?status=${f.value}` : '/admin'} className={status === f.value ? 'active' : ''}>{f.label}</Link>
        ))}
      </div>
      {leads.length === 0 ? (
        <p className="muted">Noch keine Leads{status ? ' mit diesem Status' : ''}.</p>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Eingang</th><th>Qualität</th><th>Name</th><th>PLZ</th><th>Projekt</th><th>Anlage</th><th>Freigaben</th><th>Status</th></tr>
            </thead>
            <tbody>
              {leads.map((l) => (
                <tr key={l.id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{dateTime(l.createdAt)}</td>
                  <td><span className={`badge ${l.grade}`}>{l.grade}</span> <span className="small muted">{l.score}</span></td>
                  <td><Link href={`/admin/leads/${l.id}`}>{l.contact.firstName} {l.contact.lastName}</Link></td>
                  <td>{l.plz}</td>
                  <td className="small">
                    {[l.answers.wants?.pv && 'PV', l.answers.wants?.battery && 'Speicher', l.answers.wants?.wallbox && 'Wallbox', l.answers.wants?.heatpump && 'WP'].filter(Boolean).join(' · ')}
                  </td>
                  <td>{l.estimate ? `${num(l.estimate.kWp, 1)} kWp` : '–'}</td>
                  <td>{l.consent.providers.length} / {l.matches.length}</td>
                  <td>{l.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
