'use client';

import { useActionState } from 'react';
import { login } from '../actions';

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined);
  return (
    <main className="container" style={{ maxWidth: 420, paddingTop: 48 }}>
      <div className="card">
        <h1 style={{ fontSize: '1.4rem' }}>Admin-Login</h1>
        <form action={action}>
          <div className="field">
            <label htmlFor="pw">Passwort</label>
            <input id="pw" name="password" type="password" autoComplete="current-password" required autoFocus />
          </div>
          {state?.error && <div className="errors">{state.error}</div>}
          <button className="btn" disabled={pending}>Anmelden</button>
        </form>
      </div>
    </main>
  );
}
