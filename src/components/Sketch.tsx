import { useSyncExternalStore } from 'react';
import { animatedSketch, staticSketch } from '../sketches';

const mq = typeof window !== 'undefined' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
const useReducedMotion = () =>
  useSyncExternalStore(
    (l) => {
      mq?.addEventListener('change', l);
      return () => mq?.removeEventListener('change', l);
    },
    () => mq?.matches ?? false,
  );

type Props = { id: string; large?: boolean; label: string; className?: string };

/** Inline-SVG, damit globale CSS-Variablen (Hell/Dunkel) und SMIL-Animationen wirken. */
export function Sketch({ id, large, label, className }: Props) {
  const reduced = useReducedMotion();
  const svg = (large && !reduced && animatedSketch[id]) || staticSketch[id] || '';
  return <div className={`sketch ${className ?? ''}`} role="img" aria-label={`Skizze: ${label}`} dangerouslySetInnerHTML={{ __html: svg }} />;
}
