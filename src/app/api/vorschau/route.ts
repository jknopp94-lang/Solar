import { NextResponse } from 'next/server';
import { evaluate } from '@/lib/leadService';
import { parseAnswers } from '@/lib/normalize';

// Liefert nur die Anzahl passender Betriebe – Namen gibt es erst nach Eingabe der Kontaktdaten.
export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const answers = parseAnswers((body as { answers?: unknown }).answers);
  const { matches } = evaluate(answers);
  return NextResponse.json({ count: matches.length });
}
