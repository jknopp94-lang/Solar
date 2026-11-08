import Link from 'next/link';
import { listProviders, salesThisMonth } from '@/lib/db';
import { eur } from '@/lib/format';
import { loadDemoProviders } from '../../actions';

export default function ProvidersPage() {
  const providers = listProviders();
  const used = salesThisMonth();
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <h1 style={{ fontSize: '1.5rem', margin: 0 }}>Anbieter</h1>
        <Link className="btn" href="/admin/anbieter/neu">+ Anbieter anlegen</Link>
      </div>
      <p className="muted small">
        Das Leistungsprofil jedes Betriebs (Modulformate, Speicher, Wallbox, Einzugsgebiet) bestimmt, welchen Kunden er vorgeschlagen wird.
      </p>
      {providers.length === 0 ? (
        <div className="card">
          <p>Noch keine Anbieter angelegt.</p>
          <form action={loadDemoProviders}>
            <button className="btn secondary">4 fiktive Demo-Anbieter laden</button>
          </form>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Name</th><th>Ort</th><th>Gebiet (PLZ)</th><th>Leistungen</th><th>Lead-Preis</th><th>Kontingent</th><th>Status</th></tr></thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.id}>
                  <td><Link href={`/admin/anbieter/${p.id}`}>{p.name}</Link></td>
                  <td>{p.city}</td>
                  <td className="small">{p.plzPrefixes.join(', ')}</td>
                  <td className="small">
                    {[p.caps.services.pv && 'PV', p.caps.services.battery && 'Speicher', p.caps.services.wallbox && 'Wallbox', p.caps.services.heatpump && 'WP', p.caps.services.roofRenovation && 'Dach'].filter(Boolean).join(' · ')}
                  </td>
                  <td>{eur(p.leadPrice)}</td>
                  <td>{used.get(p.id) ?? 0} / {p.maxLeadsPerMonth || '∞'}</td>
                  <td>{p.active ? 'aktiv' : 'inaktiv'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
