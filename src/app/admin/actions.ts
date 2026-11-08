'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { SESSION_COOKIE, checkPassword, createSessionValue, verifySessionValue } from '@/lib/auth';
import { cancelSale, deleteLead, deleteProvider, getLead, getProvider, recordSale, saveProvider, updateLead, type ProviderInput } from '@/lib/db';
import { DEMO_PROVIDERS } from '@/lib/demo';
import type { BackupLevel, LeadStatus, ModuleFormat, ProviderCaps, RoofCovering } from '@/lib/types';

async function requireAdmin() {
  const jar = await cookies();
  if (!(await verifySessionValue(jar.get(SESSION_COOKIE)?.value))) redirect('/admin/login');
}

export async function login(_prev: { error?: string } | undefined, form: FormData) {
  if (!process.env.ADMIN_PASSWORD || !process.env.SESSION_SECRET) {
    return { error: 'ADMIN_PASSWORD und SESSION_SECRET sind nicht gesetzt (siehe .env.example).' };
  }
  if (!(await checkPassword(String(form.get('password') ?? '')))) {
    await new Promise((r) => setTimeout(r, 800));
    return { error: 'Falsches Passwort.' };
  }
  const { value, maxAge } = await createSessionValue();
  (await cookies()).set(SESSION_COOKIE, value, { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge, path: '/' });
  redirect('/admin');
}

export async function logout() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect('/admin/login');
}

// ---------- Leads ----------

const STATUSES: LeadStatus[] = ['neu', 'geprueft', 'verkauft', 'abgelehnt'];

export async function setLeadStatus(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id'));
  const status = String(form.get('status')) as LeadStatus;
  if (STATUSES.includes(status)) updateLead(id, { status });
  revalidatePath(`/admin/leads/${id}`);
}

export async function saveLeadNotes(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id'));
  updateLead(id, { notes: String(form.get('notes') ?? '').slice(0, 5000) });
  revalidatePath(`/admin/leads/${id}`);
}

export async function sellLead(form: FormData) {
  await requireAdmin();
  const id = String(form.get('id'));
  const providerId = Number(form.get('providerId'));
  const price = Math.max(0, Number(form.get('price') ?? 0));
  const lead = getLead(id);
  // Verkauf nur an Anbieter, für die der Kunde die Weitergabe freigegeben hat.
  if (!lead || !lead.consent.providers.some((p) => p.id === providerId) || !getProvider(providerId)) return;
  recordSale(id, providerId, price);
  revalidatePath(`/admin/leads/${id}`);
}

export async function cancelLeadSale(form: FormData) {
  await requireAdmin();
  cancelSale(Number(form.get('saleId')));
  revalidatePath(`/admin/leads/${String(form.get('id'))}`);
}

export async function removeLead(form: FormData) {
  await requireAdmin();
  deleteLead(String(form.get('id')));
  redirect('/admin');
}

// ---------- Anbieter ----------

function list<T extends string>(form: FormData, key: string, allowed: readonly T[]): T[] {
  return form.getAll(key).map(String).filter((v): v is T => (allowed as readonly string[]).includes(v));
}
const on = (form: FormData, key: string) => form.get(key) === 'on';
const text = (form: FormData, key: string, max = 300) => String(form.get(key) ?? '').trim().slice(0, max);

function providerFromForm(form: FormData): ProviderInput {
  const caps: ProviderCaps = {
    services: { pv: on(form, 'svc_pv'), battery: on(form, 'svc_battery'), wallbox: on(form, 'svc_wallbox'), heatpump: on(form, 'svc_heatpump'), roofRenovation: on(form, 'svc_roof') },
    mounting: {
      pitched: on(form, 'mnt_pitched'),
      flat: on(form, 'mnt_flat'),
      coverings: list<RoofCovering>(form, 'coverings', ['ziegel', 'beton', 'schiefer', 'bitumen', 'trapezblech', 'faserzement']),
    },
    modules: {
      formats: list<ModuleFormat>(form, 'formats', ['kompakt', 'standard', 'gross']),
      fullBlack: on(form, 'mod_fullblack'),
      glassGlass: on(form, 'mod_glass'),
      europe: on(form, 'mod_europe'),
      brands: text(form, 'mod_brands'),
    },
    battery: {
      chemistries: list(form, 'chem', ['lfp', 'nmc'] as const),
      backup: list<BackupLevel>(form, 'backup', ['keine', 'notstrom', 'ersatzstrom']),
      expandable: on(form, 'bat_expandable'),
      brands: text(form, 'bat_brands'),
    },
    wallbox: {
      maxKw: Number(form.get('wb_kw')) === 22 ? 22 : 11,
      pvSurplus: on(form, 'wb_surplus'),
      phaseSwitching: on(form, 'wb_phase'),
      bidirectional: on(form, 'wb_bidi'),
      eichrecht: on(form, 'wb_eich'),
      brands: text(form, 'wb_brands'),
    },
    financing: { kauf: on(form, 'fin_kauf'), kredit: on(form, 'fin_kredit'), miete: on(form, 'fin_miete') },
  };
  return {
    name: text(form, 'name', 120) || 'Unbenannt',
    contactName: text(form, 'contactName', 120),
    email: text(form, 'email', 160),
    phone: text(form, 'phone', 40),
    website: text(form, 'website', 200),
    city: text(form, 'city', 80),
    plzPrefixes: text(form, 'plz', 1000).split(/[\s,;]+/).map((s) => s.replace(/\D/g, '')).filter(Boolean),
    leadPrice: Math.max(0, Number(form.get('leadPrice') ?? 0)),
    maxLeadsPerMonth: Math.max(0, Math.floor(Number(form.get('maxLeads') ?? 0))),
    active: on(form, 'active'),
    notes: text(form, 'notes', 3000),
    caps,
  };
}

export async function saveProviderAction(form: FormData) {
  await requireAdmin();
  const idRaw = Number(form.get('id'));
  const id = saveProvider(providerFromForm(form), idRaw > 0 ? idRaw : undefined);
  revalidatePath('/admin/anbieter');
  redirect(`/admin/anbieter/${id}?gespeichert=1`);
}

export async function deleteProviderAction(form: FormData) {
  await requireAdmin();
  deleteProvider(Number(form.get('id')));
  revalidatePath('/admin/anbieter');
  redirect('/admin/anbieter');
}

export async function loadDemoProviders() {
  await requireAdmin();
  for (const p of DEMO_PROVIDERS) saveProvider(p);
  revalidatePath('/admin/anbieter');
}
