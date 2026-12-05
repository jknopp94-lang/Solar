import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react';

type HandleProps = {
  onPointerDown: (e: RPointerEvent<HTMLElement>) => void;
  onPointerMove: (e: RPointerEvent<HTMLElement>) => void;
  onPointerUp: (e: RPointerEvent<HTMLElement>) => void;
  onPointerCancel: (e: RPointerEvent<HTMLElement>) => void;
};

type Drag = { id: string; from: number; to: number; startY: number; startScroll: number; clientY: number; slot: number };

type Props = {
  items: string[];
  onReorder: (next: string[]) => void;
  render: (id: string, handle: HandleProps, dragging: boolean) => ReactNode;
};

const EDGE = 90;

/** Sortierbare Liste per Griff (Touch + Maus), ohne Bibliothek. */
export function Sortable({ items, onReorder, render }: Props) {
  const refs = useRef(new Map<string, HTMLLIElement>());
  const drag = useRef<Drag | null>(null);
  const [, force] = useState(0);
  const raf = useRef(0);

  const update = (clientY: number) => {
    const d = drag.current;
    if (!d) return;
    d.clientY = clientY;
    const dy = clientY - d.startY + (window.scrollY - d.startScroll);
    const to = Math.max(0, Math.min(items.length - 1, d.from + Math.round(dy / d.slot)));
    if (to !== d.to) navigator.vibrate?.(8);
    d.to = to;
    force((n) => n + 1);
  };

  const loop = () => {
    const d = drag.current;
    if (!d) return;
    const bottomEdge = window.innerHeight - EDGE - (document.querySelector('.timer')?.clientHeight ?? 0);
    const speed = d.clientY < EDGE ? -(EDGE - d.clientY) / 6 : d.clientY > bottomEdge ? (d.clientY - bottomEdge) / 6 : 0;
    if (speed) {
      window.scrollBy(0, speed);
      update(d.clientY);
    }
    raf.current = requestAnimationFrame(loop);
  };

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const end = (commit: boolean) => {
    const d = drag.current;
    cancelAnimationFrame(raf.current);
    drag.current = null;
    document.body.classList.remove('dragging');
    if (d && commit && d.to !== d.from) {
      const next = [...items];
      const [moved] = next.splice(d.from, 1);
      next.splice(d.to, 0, moved);
      onReorder(next);
    }
    force((n) => n + 1);
  };

  const handleFor = (id: string): HandleProps => ({
    onPointerDown: (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      const from = items.indexOf(id);
      const rects = items.map((x) => refs.current.get(x)!.getBoundingClientRect());
      const slot = rects.length > 1 ? (rects[rects.length - 1].top - rects[0].top) / (rects.length - 1) : rects[0].height;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current = { id, from, to: from, startY: e.clientY, startScroll: window.scrollY, clientY: e.clientY, slot: slot || 1 };
      document.body.classList.add('dragging');
      navigator.vibrate?.(15);
      force((n) => n + 1);
      raf.current = requestAnimationFrame(loop);
    },
    onPointerMove: (e) => drag.current && update(e.clientY),
    onPointerUp: () => end(true),
    onPointerCancel: () => end(false),
  });

  const d = drag.current;
  return (
    <ul className="sortable">
      {items.map((id, i) => {
        let style: CSSProperties | undefined;
        const isDragged = d?.id === id;
        if (d && isDragged) {
          const dy = d.clientY - d.startY + (window.scrollY - d.startScroll);
          style = { transform: `translateY(${dy}px)`, zIndex: 3, transition: 'none' };
        } else if (d) {
          if (d.from < d.to && i > d.from && i <= d.to) style = { transform: `translateY(${-d.slot}px)` };
          else if (d.to < d.from && i >= d.to && i < d.from) style = { transform: `translateY(${d.slot}px)` };
        }
        return (
          <li
            key={id}
            ref={(el) => {
              if (el) refs.current.set(id, el);
              else refs.current.delete(id);
            }}
            className={`sortable-item ${isDragged ? 'is-dragged' : ''}`}
            style={style}
          >
            {render(id, handleFor(id), isDragged)}
          </li>
        );
      })}
    </ul>
  );
}
