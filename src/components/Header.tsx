import type { ReactNode } from 'react';
import { back } from '../router';

export function Header({ title, sub, backTo, right }: { title: string; sub?: string; backTo?: string; right?: ReactNode }) {
  return (
    <header className="top">
      {backTo != null ? (
        <button className="icon-btn" onClick={() => back(backTo)} aria-label="Zurück">
          <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      ) : (
        <span className="icon-spacer" />
      )}
      <div className="top-title">
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {right ?? <span className="icon-spacer" />}
    </header>
  );
}
