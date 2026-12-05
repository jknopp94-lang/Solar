import { useState } from 'react';
import { allExercises, getExercise, plan } from '../plan';
import { sessionPlan, sessionTitle } from '../workout';
import { bestWeight, deleteSession, previousLog, useSessions } from '../storage';
import { fmtDate, fmtDuration, fmtKg, fmtSets, fmtTime } from '../format';
import { Header } from './Header';
import { Sketch } from './Sketch';

export function History() {
  const [tab, setTab] = useState<'sessions' | 'exercises'>('sessions');
  return (
    <main className="page">
      <Header title="Verlauf" backTo="" />
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'sessions'} onClick={() => setTab('sessions')}>Einheiten</button>
        <button role="tab" aria-selected={tab === 'exercises'} onClick={() => setTab('exercises')}>Übungen</button>
      </div>
      {tab === 'sessions' ? <SessionList /> : <ExerciseStats />}
    </main>
  );
}

function SessionList() {
  const sessions = useSessions();
  const [open, setOpen] = useState<string | null>(null);
  const list = [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  if (!list.length) return <p className="muted pad">Noch keine Einheiten. Leg los!</p>;

  return (
    <ul className="hist-list">
      {list.map((s) => {
        const sets = s.exercises.reduce((n, e) => n + e.sets.filter((x) => x.done).length, 0);
        const isOpen = open === s.id;
        return (
          <li key={s.id} className="card hist">
            <button className="hist-head" onClick={() => setOpen(isOpen ? null : s.id)} aria-expanded={isOpen}>
              <div>
                <strong>{sessionTitle(s)}</strong>
                <span className="muted small">
                  {fmtDate(s.startedAt)} · {fmtTime(s.startedAt)}
                  {s.finishedAt ? ` · ${fmtDuration(s.startedAt, s.finishedAt)}` : ' · läuft'} · {sets} Sätze
                </span>
              </div>
              <span className={`chev ${isOpen ? 'open' : ''}`} aria-hidden="true">›</span>
            </button>
            {isOpen && (
              <div className="hist-body">
                <table>
                  <tbody>
                    {sessionPlan(s).map(getExercise).filter((ex) => ex != null).map((ex) => {
                      const log = s.exercises.find((e) => e.exerciseId === ex.id);
                      return (
                        <tr key={ex.id}>
                          <th scope="row">{ex.name}</th>
                          <td>{log ? fmtSets(log.sets) : '–'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <button
                  className="btn small danger"
                  onClick={() => confirm('Diese Einheit wirklich löschen?') && deleteSession(s.id)}
                >
                  Einheit löschen
                </button>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ExerciseStats() {
  const sessions = useSessions();
  return (
    <>
      {plan.days.map((d) => (
        <section key={d.id}>
          <h2 className="section-h">{d.title}</h2>
          <ul className="stat-list">
            {allExercises.filter((e) => e.dayId === d.id).map((ex) => {
              const best = bestWeight(sessions, ex.id);
              const last = previousLog(sessions, ex.id);
              return (
                <li key={ex.id} className="card stat">
                  <Sketch id={ex.id} label={ex.name} className="thumb sm" />
                  <div>
                    <strong>{ex.name}</strong>
                    <span className="muted small">Bestes Gewicht: <b>{fmtKg(best)}</b></span>
                    <span className="muted small">
                      Zuletzt: {last ? `${fmtSets(last.log.sets)} (${fmtDate(last.session.startedAt)})` : '–'}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}
