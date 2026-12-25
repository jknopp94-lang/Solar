import Questionnaire from '@/components/Questionnaire';

export default function Home() {
  return (
    <main className="container">
      <section className="hero">
        <h1>Welcher Solarbetrieb passt wirklich zu Ihrem Dach?</h1>
        <p>
          Fachbetriebe in Dortmund und Umgebung verbauen sehr unterschiedliche Module, Speicher und Wallboxen.
          Wir gleichen Ihr Dach, Ihr Auto und Ihre Wünsche mit dem tatsächlichen Leistungsangebot der Betriebe ab –
          und schlagen nur die vor, die dazu passen.
        </p>
        <p><a className="btn secondary" href="/dachplaner">Neu: Dach in 3D planen →</a></p>
        <div className="usp">
          <div><strong>Modulformat passend zum Dach</strong>Wir rechnen aus, ob kompakte, Standard- oder Großformat-Module am meisten Leistung bringen.</div>
          <div><strong>Wallbox passend zum Auto</strong>Ein- oder dreiphasig, 11 oder 22 kW, bidirektional – abgestimmt auf Ihr Fahrzeug.</div>
          <div><strong>Speicher nach Bedarf</strong>LFP, erweiterbar, Notstrom oder Ersatzstrom fürs ganze Haus.</div>
          <div><strong>Sie entscheiden</strong>Ihre Daten gehen nur an Betriebe, die Sie selbst auswählen.</div>
        </div>
      </section>
      <Questionnaire />
    </main>
  );
}
