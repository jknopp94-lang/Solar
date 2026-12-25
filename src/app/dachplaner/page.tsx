import type { Metadata } from 'next';
import RoofPlanner from '@/components/planner/RoofPlanner';

export const metadata: Metadata = {
  title: '3D-Dachplaner – Solarmodule auf Ihrem Dach planen',
  description: 'Adresse eingeben, Dach in 3D ansehen, per Ziegelzählung genau vermessen und mit Solarmodulen belegen.',
};

export default function DachplanerPage() {
  return (
    <main className="planner-main">
      <div className="container">
        <h1 style={{ fontSize: 'clamp(1.4rem, 3vw, 2rem)', margin: '20px 0 4px' }}>3D-Dachplaner</h1>
        <p className="muted" style={{ marginBottom: 16 }}>Adresse eingeben, Dach prüfen, mit Ziegeln genau vermessen und Module platzieren.</p>
      </div>
      <RoofPlanner />
    </main>
  );
}
