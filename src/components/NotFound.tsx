import { Header } from './Header';

export function NotFound() {
  return (
    <main className="page">
      <Header title="Nicht gefunden" backTo="" />
      <p className="muted pad">Diese Seite gibt es nicht.</p>
    </main>
  );
}
