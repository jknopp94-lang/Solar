import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = {
  title: `${SITE_NAME} – passende Solarbetriebe für Ihr Dach`,
  description: 'Photovoltaik, Speicher und Wallbox: Wir gleichen Ihr Dach und Ihre Wünsche mit den Leistungen regionaler Fachbetriebe in Dortmund und Umgebung ab.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="de">
      <body>
        <header className="site-header">
          <div className="container">
            <Link href="/" className="brand"><span className="brand-dot" aria-hidden />{SITE_NAME}</Link>
            <span className="muted small">Dortmund &amp; Umgebung</span>
          </div>
        </header>
        {children}
        <footer className="site-footer">
          <div className="container">
            <Link href="/impressum">Impressum</Link>
            <Link href="/datenschutz">Datenschutz</Link>
          </div>
        </footer>
      </body>
    </html>
  );
}
