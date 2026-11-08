import { NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { createLead, updateLead, UPLOAD_DIR } from '@/lib/db';
import { CONSENT_VERSION } from '@/lib/legal';
import { evaluate } from '@/lib/leadService';
import { notifyAdmin } from '@/lib/notify';
import { parseAnswers, parseContact, validateAnswers, validateContact } from '@/lib/normalize';
import { scoreLead } from '@/lib/scoring';
import type { ConsentRecord } from '@/lib/types';

const MAX_PHOTOS = 2;
const MAX_BYTES = 8 * 1024 * 1024;
/** Mindestdauer zum Ausfüllen – schnellere Absendungen stammen fast immer von Bots. */
const MIN_FILL_MS = 20_000;

/** Erkennt das Bildformat anhand der ersten Bytes (Dateiendung/Mime-Type sind fälschbar). */
function detectImage(buf: Buffer): string | null {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png';
  if (buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
  if (buf.subarray(4, 8).toString('ascii') === 'ftyp' && /^(heic|heix|mif1|msf1|hevc)/.test(buf.subarray(8, 12).toString('ascii'))) return 'heic';
  return null;
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ errors: ['Ungültige Anfrage.'] }, { status: 400 });
  }

  const parse = (key: string) => {
    try {
      return JSON.parse(String(form.get(key) ?? '{}'));
    } catch {
      return {};
    }
  };
  const answers = parseAnswers(parse('answers'));
  const contact = parseContact(parse('contact'));
  const consentIn = parse('consent') as { privacy?: boolean; contact?: boolean };

  // Bot-Schutz: Honeypot gefüllt oder zu schnell → still "erfolgreich" ohne Speicherung.
  const elapsed = Number(form.get('elapsed') ?? 0);
  if (String(form.get('website') ?? '') !== '' || elapsed < MIN_FILL_MS) {
    return NextResponse.json({ id: 'x', token: 'x', matches: [] });
  }

  const errors = [...validateAnswers(answers), ...validateContact(contact)];
  if (consentIn.privacy !== true || consentIn.contact !== true) errors.push('Bitte den Einwilligungen zustimmen.');

  const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_PHOTOS);
  const buffers: { buf: Buffer; ext: string }[] = [];
  for (const f of files) {
    if (f.size > MAX_BYTES) {
      errors.push('Fotos dürfen maximal 8 MB groß sein.');
      continue;
    }
    const buf = Buffer.from(await f.arrayBuffer());
    const ext = detectImage(buf);
    if (!ext) errors.push('Bitte nur Fotos im Format JPG, PNG, WebP oder HEIC hochladen.');
    else buffers.push({ buf, ext });
  }
  if (errors.length) return NextResponse.json({ errors }, { status: 422 });

  const { analysis, estimate, matches } = evaluate(answers);
  const score = scoreLead(answers, contact, estimate, buffers.length);
  const now = new Date().toISOString();
  const consent: ConsentRecord = { privacyAt: now, contactAt: now, textVersion: CONSENT_VERSION, providers: [] };
  const { id, token } = createLead({ answers, contact, analysis, estimate, score, matches, consent });

  if (buffers.length) {
    const dir = path.join(UPLOAD_DIR, id);
    await fs.mkdir(dir, { recursive: true });
    const names: string[] = [];
    for (const { buf, ext } of buffers) {
      const name = `${crypto.randomBytes(8).toString('hex')}.${ext}`;
      await fs.writeFile(path.join(dir, name), buf);
      names.push(name);
    }
    updateLead(id, { photos: names });
  }

  await notifyAdmin(
    `Neuer Lead (${score.grade}, ${score.points} P.) – ${answers.plz} ${contact.lastName}`,
    `${contact.firstName} ${contact.lastName}, ${answers.plz}\n${estimate ? `${estimate.kWp} kWp\n` : ''}Passende Anbieter: ${matches.length}\n` +
      (process.env.PUBLIC_BASE_URL ? `${process.env.PUBLIC_BASE_URL}/admin/leads/${id}` : ''),
  );

  // An den Kunden gehen nur öffentliche Anbieterinfos, keine Preise oder Kontingente.
  return NextResponse.json({
    id,
    token,
    matches: matches.map((m) => ({ ...m })),
  });
}
