import Link from 'next/link';
import { logout } from '../actions';

export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="container admin-main">
      <nav className="admin-nav" style={{ marginBottom: 24 }}>
        <Link href="/admin">Leads</Link>
        <Link href="/admin/anbieter">Anbieter</Link>
        <span style={{ flex: 1 }} />
        <form action={logout}><button className="btn secondary small">Abmelden</button></form>
      </nav>
      {children}
    </div>
  );
}
