import { allExercises, getDay, nextDayId, plan } from '../plan';
import { go } from '../router';
import { activeSession, lastSession, useSessions } from '../storage';
import { fmtDate } from '../format';
import { doneCount } from '../workout';

export function Home() {
  const sessions = useSessions();
  const active = activeSession(sessions);
  const last = lastSession(sessions);
  const suggested = active?.dayId ?? nextDayId(last?.dayId);

  return (
    <main className="page">
      <header className="hero">
        <h1>{plan.name}</h1>
        <p>3er-Split · {allExercises.length} Übungen</p>
      </header>

      {active && (
        <ActiveCard dayId={active.dayId} />
      )}

      <section aria-labelledby="days-h">
        <h2 id="days-h" className="section-h">Trainingstag wählen</h2>
        <ul className="day-list">
          {plan.days.map((d) => {
            const isSuggested = d.id === suggested;
            const lastOfDay = [...sessions].filter((s) => s.dayId === d.id && s.finishedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
            return (
              <li key={d.id}>
                <button className={`card day-card ${isSuggested ? 'suggested' : ''}`} onClick={() => go(`day/${d.id}`)}>
                  <div className="day-card-text">
                    {isSuggested && <span className="badge">{active?.dayId === d.id ? 'Läuft' : 'Als Nächstes'}</span>}
                    <strong>{d.title}</strong>
                    <span className="muted">
                      {d.exercises.length} Übungen · {lastOfDay ? `zuletzt ${fmtDate(lastOfDay.startedAt)}` : 'noch nicht trainiert'}
                    </span>
                  </div>
                  <span className="chev" aria-hidden="true">›</span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <nav className="link-row">
        <button className="btn" onClick={() => go('history')}>Verlauf</button>
        <button className="btn" onClick={() => go('settings')}>Einstellungen</button>
      </nav>
    </main>
  );
}

function ActiveCard({ dayId }: { dayId: string }) {
  const sessions = useSessions();
  const active = activeSession(sessions);
  const day = getDay(dayId);
  if (!day || !active) return null;
  const total = day.exercises.reduce((n, e) => n + e.sets, 0);
  const done = day.exercises.reduce((n, e) => n + doneCount(active, e), 0);
  return (
    <button className="card active-card" onClick={() => go(`day/${dayId}`)}>
      <span className="badge">Training läuft</span>
      <strong>{day.title} fortsetzen</strong>
      <span className="muted">{done} von {total} Sätzen erledigt</span>
      <span className="progress"><span style={{ width: `${(done / total) * 100}%` }} /></span>
    </button>
  );
}
