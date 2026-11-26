import { useCallback, useEffect, useRef, useState } from 'react';

const KEY = 'trainingsplan.timer';
let audio: AudioContext | null = null;

function unlockAudio() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audio && Ctx) audio = new Ctx();
    if (audio?.state === 'suspended') void audio.resume();
  } catch {
    audio = null;
  }
}

function beep() {
  if (!audio) return;
  const t = audio.currentTime;
  [0, 0.25, 0.5].forEach((d) => {
    const o = audio!.createOscillator();
    const g = audio!.createGain();
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.3, t + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.18);
    o.connect(g).connect(audio!.destination);
    o.start(t + d);
    o.stop(t + d + 0.2);
  });
}

function loadEnd(): number | null {
  try {
    const v = Number(localStorage.getItem(KEY));
    return v > Date.now() ? v : null;
  } catch {
    return null;
  }
}

export function useRestTimer() {
  const [endAt, setEndAt] = useState<number | null>(loadEnd);
  const [total, setTotal] = useState(90);
  const [now, setNow] = useState(Date.now());
  const [finished, setFinished] = useState(false);
  const firedFor = useRef<number | null>(null);

  const persist = (v: number | null) => {
    try {
      if (v) localStorage.setItem(KEY, String(v));
      else localStorage.removeItem(KEY);
    } catch {
      /* ignorieren */
    }
  };

  const start = useCallback((seconds: number) => {
    unlockAudio();
    const end = Date.now() + seconds * 1000;
    setTotal(seconds);
    setEndAt(end);
    setFinished(false);
    setNow(Date.now());
    persist(end);
  }, []);

  const add = useCallback((seconds: number) => {
    setEndAt((e) => {
      if (!e) return e;
      const next = Math.max(Date.now() + 1000, e + seconds * 1000);
      persist(next);
      return next;
    });
    setTotal((t) => Math.max(1, t + seconds));
  }, []);

  const stop = useCallback(() => {
    setEndAt(null);
    setFinished(false);
    persist(null);
  }, []);

  useEffect(() => {
    if (!endAt) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [endAt]);

  useEffect(() => {
    if (endAt && now >= endAt && firedFor.current !== endAt) {
      firedFor.current = endAt;
      navigator.vibrate?.([300, 150, 300, 150, 300]);
      beep();
      setEndAt(null);
      persist(null);
      setFinished(true);
    }
  }, [now, endAt]);

  useEffect(() => {
    if (!finished) return;
    const id = window.setTimeout(() => setFinished(false), 6000);
    return () => window.clearTimeout(id);
  }, [finished]);

  const remaining = endAt ? Math.max(0, (endAt - now) / 1000) : 0;
  return { running: endAt != null, remaining, total, finished, start, add, stop, dismiss: () => setFinished(false) };
}

export type RestTimer = ReturnType<typeof useRestTimer>;
