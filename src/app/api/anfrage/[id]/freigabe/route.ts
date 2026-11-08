import { NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { getLead, updateLead } from '@/lib/db';
import { notifyAdmin } from '@/lib/notify';

const MAX_PROVIDERS = 3;

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = (await req.json().catch(() => ({}))) as { token?: unknown; providerIds?: unknown };
  const lead = getLead(id);
  const token = typeof body.token === 'string' ? body.token : '';
  if (!lead || token.length !== lead.token.length || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(lead.token))) {
    return NextResponse.json({ errors: ['Anfrage nicht gefunden.'] }, { status: 404 });
  }
  if (lead.consent.providers.length > 0) {
    return NextResponse.json({ errors: ['Die Auswahl wurde bereits gespeichert.'] }, { status: 409 });
  }

  const requested = Array.isArray(body.providerIds) ? body.providerIds.map(Number) : [];
  // Nur Anbieter freigeben, die beim Absenden tatsächlich vorgeschlagen wurden.
  const chosen = lead.matches.filter((m) => requested.includes(m.providerId)).slice(0, MAX_PROVIDERS);
  const at = new Date().toISOString();
  updateLead(id, { consent: { ...lead.consent, providers: chosen.map((m) => ({ id: m.providerId, name: m.name, at })) } });

  if (chosen.length) {
    await notifyAdmin(`Freigabe für ${chosen.length} Anbieter – Lead ${lead.contact.lastName}`, chosen.map((c) => `• ${c.name}`).join('\n'));
  }
  return NextResponse.json({ ok: true });
}
