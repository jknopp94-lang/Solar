import 'server-only';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Answers, ConsentRecord, Contact, Estimate, LeadStatus, MatchResult, Provider, ProviderCaps, RoofAnalysis } from './types';
import type { LeadScore } from './scoring';

export const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), 'data');
export const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

const g = globalThis as unknown as { __solarDb?: DatabaseSync };

export function getDb(): DatabaseSync {
  if (!g.__solarDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = new DatabaseSync(path.join(DATA_DIR, 'solar.db'));
    db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    migrate(db);
    g.__solarDb = db;
  }
  return g.__solarDb;
}

function migrate(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS providers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      contact_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      website TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      plz_prefixes TEXT NOT NULL DEFAULT '',
      lead_price REAL NOT NULL DEFAULT 0,
      max_leads_per_month INTEGER NOT NULL DEFAULT 0,
      active INTEGER NOT NULL DEFAULT 1,
      notes TEXT NOT NULL DEFAULT '',
      caps TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS leads (
      id TEXT PRIMARY KEY,
      token TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      status TEXT NOT NULL DEFAULT 'neu',
      plz TEXT NOT NULL,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      score INTEGER NOT NULL,
      grade TEXT NOT NULL,
      answers TEXT NOT NULL,
      contact TEXT NOT NULL,
      analysis TEXT,
      estimate TEXT,
      score_detail TEXT NOT NULL,
      matches TEXT NOT NULL,
      photos TEXT NOT NULL DEFAULT '[]',
      consent TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT ''
    );
    CREATE INDEX IF NOT EXISTS leads_created ON leads(created_at);
    CREATE TABLE IF NOT EXISTS lead_sales (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
      provider_id INTEGER NOT NULL REFERENCES providers(id),
      price REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'verkauft',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(lead_id, provider_id)
    );
  `);
}

// ---------- Anbieter ----------

type Row = Record<string, unknown>;

function rowToProvider(r: Row): Provider {
  return {
    id: Number(r.id),
    name: String(r.name),
    contactName: String(r.contact_name),
    email: String(r.email),
    phone: String(r.phone),
    website: String(r.website),
    city: String(r.city),
    plzPrefixes: String(r.plz_prefixes).split(',').map((s) => s.trim()).filter(Boolean),
    leadPrice: Number(r.lead_price),
    maxLeadsPerMonth: Number(r.max_leads_per_month),
    active: Number(r.active) === 1,
    notes: String(r.notes),
    caps: JSON.parse(String(r.caps)) as ProviderCaps,
  };
}

export function listProviders(): Provider[] {
  return (getDb().prepare('SELECT * FROM providers ORDER BY active DESC, name').all() as Row[]).map(rowToProvider);
}

export function getProvider(id: number): Provider | null {
  const r = getDb().prepare('SELECT * FROM providers WHERE id = ?').get(id) as Row | undefined;
  return r ? rowToProvider(r) : null;
}

export type ProviderInput = Omit<Provider, 'id'>;

export function saveProvider(p: ProviderInput, id?: number): number {
  const db = getDb();
  const values = [
    p.name, p.contactName, p.email, p.phone, p.website, p.city, p.plzPrefixes.join(','),
    p.leadPrice, p.maxLeadsPerMonth, p.active ? 1 : 0, p.notes, JSON.stringify(p.caps),
  ];
  if (id) {
    db.prepare(
      `UPDATE providers SET name=?, contact_name=?, email=?, phone=?, website=?, city=?, plz_prefixes=?,
       lead_price=?, max_leads_per_month=?, active=?, notes=?, caps=? WHERE id=?`,
    ).run(...values, id);
    return id;
  }
  const res = db.prepare(
    `INSERT INTO providers (name, contact_name, email, phone, website, city, plz_prefixes, lead_price,
     max_leads_per_month, active, notes, caps) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(...values);
  return Number(res.lastInsertRowid);
}

export function deleteProvider(id: number) {
  const db = getDb();
  const sold = db.prepare('SELECT COUNT(*) n FROM lead_sales WHERE provider_id = ?').get(id) as { n: number };
  if (Number(sold.n) > 0) {
    // Verkaufshistorie erhalten – nur deaktivieren.
    db.prepare('UPDATE providers SET active = 0 WHERE id = ?').run(id);
  } else {
    db.prepare('DELETE FROM providers WHERE id = ?').run(id);
  }
}

/** Anzahl verkaufter Leads je Anbieter im laufenden Monat (für das Monatskontingent). */
export function salesThisMonth(): Map<number, number> {
  const rows = getDb()
    .prepare(`SELECT provider_id, COUNT(*) n FROM lead_sales WHERE status = 'verkauft' AND created_at >= date('now','start of month') GROUP BY provider_id`)
    .all() as Row[];
  return new Map(rows.map((r) => [Number(r.provider_id), Number(r.n)]));
}

/** Anbieter, die (noch) Leads abnehmen können: aktiv und Kontingent nicht ausgeschöpft. */
export function listAvailableProviders(): Provider[] {
  const used = salesThisMonth();
  return listProviders().filter((p) => p.active && (p.maxLeadsPerMonth <= 0 || (used.get(p.id) ?? 0) < p.maxLeadsPerMonth));
}

// ---------- Leads ----------

export interface Lead {
  id: string;
  token: string;
  createdAt: string;
  status: LeadStatus;
  plz: string;
  score: number;
  grade: 'A' | 'B' | 'C';
  answers: Answers;
  contact: Contact;
  analysis: RoofAnalysis | null;
  estimate: Estimate | null;
  scoreDetail: LeadScore;
  matches: MatchResult[];
  photos: string[];
  consent: ConsentRecord;
  notes: string;
}

function rowToLead(r: Row): Lead {
  const j = <T,>(v: unknown, fb: T): T => (v ? (JSON.parse(String(v)) as T) : fb);
  return {
    id: String(r.id),
    token: String(r.token),
    createdAt: String(r.created_at),
    status: String(r.status) as LeadStatus,
    plz: String(r.plz),
    score: Number(r.score),
    grade: String(r.grade) as Lead['grade'],
    answers: j(r.answers, {} as Answers),
    contact: j(r.contact, {} as Contact),
    analysis: j(r.analysis, null),
    estimate: j(r.estimate, null),
    scoreDetail: j(r.score_detail, { points: 0, grade: 'C', reasons: [] }),
    matches: j(r.matches, []),
    photos: j(r.photos, []),
    consent: j(r.consent, { privacyAt: '', contactAt: '', textVersion: '', providers: [] }),
    notes: String(r.notes),
  };
}

export function createLead(input: {
  answers: Answers;
  contact: Contact;
  analysis: RoofAnalysis | null;
  estimate: Estimate | null;
  score: LeadScore;
  matches: MatchResult[];
  consent: ConsentRecord;
}): { id: string; token: string } {
  const id = crypto.randomUUID();
  const token = crypto.randomBytes(24).toString('hex');
  getDb()
    .prepare(
      `INSERT INTO leads (id, token, plz, first_name, last_name, email, phone, score, grade, answers, contact,
       analysis, estimate, score_detail, matches, consent) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(
      id, token, input.answers.plz, input.contact.firstName, input.contact.lastName, input.contact.email,
      input.contact.phone, input.score.points, input.score.grade, JSON.stringify(input.answers),
      JSON.stringify(input.contact), JSON.stringify(input.analysis), JSON.stringify(input.estimate),
      JSON.stringify(input.score), JSON.stringify(input.matches), JSON.stringify(input.consent),
    );
  return { id, token };
}

export function getLead(id: string): Lead | null {
  const r = getDb().prepare('SELECT * FROM leads WHERE id = ?').get(id) as Row | undefined;
  return r ? rowToLead(r) : null;
}

export function listLeads(filter: { status?: string } = {}): Lead[] {
  const db = getDb();
  const rows = filter.status
    ? (db.prepare('SELECT * FROM leads WHERE status = ? ORDER BY created_at DESC LIMIT 500').all(filter.status) as Row[])
    : (db.prepare('SELECT * FROM leads ORDER BY created_at DESC LIMIT 500').all() as Row[]);
  return rows.map(rowToLead);
}

export function updateLead(id: string, fields: { status?: LeadStatus; notes?: string; photos?: string[]; consent?: ConsentRecord }) {
  const db = getDb();
  if (fields.status) db.prepare('UPDATE leads SET status = ? WHERE id = ?').run(fields.status, id);
  if (fields.notes !== undefined) db.prepare('UPDATE leads SET notes = ? WHERE id = ?').run(fields.notes, id);
  if (fields.photos) db.prepare('UPDATE leads SET photos = ? WHERE id = ?').run(JSON.stringify(fields.photos), id);
  if (fields.consent) db.prepare('UPDATE leads SET consent = ? WHERE id = ?').run(JSON.stringify(fields.consent), id);
}

export function deleteLead(id: string) {
  getDb().prepare('DELETE FROM leads WHERE id = ?').run(id);
  fs.rmSync(path.join(UPLOAD_DIR, id), { recursive: true, force: true });
}

// ---------- Verkäufe ----------

export interface Sale {
  id: number;
  leadId: string;
  providerId: number;
  providerName: string;
  price: number;
  status: 'verkauft' | 'storniert';
  createdAt: string;
}

export function listSales(leadId?: string): Sale[] {
  const sql = `SELECT s.*, p.name provider_name FROM lead_sales s JOIN providers p ON p.id = s.provider_id
               ${leadId ? 'WHERE s.lead_id = ?' : ''} ORDER BY s.created_at DESC`;
  const rows = (leadId ? getDb().prepare(sql).all(leadId) : getDb().prepare(sql).all()) as Row[];
  return rows.map((r) => ({
    id: Number(r.id),
    leadId: String(r.lead_id),
    providerId: Number(r.provider_id),
    providerName: String(r.provider_name),
    price: Number(r.price),
    status: String(r.status) as Sale['status'],
    createdAt: String(r.created_at),
  }));
}

export function recordSale(leadId: string, providerId: number, price: number) {
  getDb()
    .prepare(
      `INSERT INTO lead_sales (lead_id, provider_id, price) VALUES (?,?,?)
       ON CONFLICT(lead_id, provider_id) DO UPDATE SET price = excluded.price, status = 'verkauft'`,
    )
    .run(leadId, providerId, price);
  getDb().prepare(`UPDATE leads SET status = 'verkauft' WHERE id = ?`).run(leadId);
}

export function cancelSale(saleId: number) {
  getDb().prepare(`UPDATE lead_sales SET status = 'storniert' WHERE id = ?`).run(saleId);
}

export function stats() {
  const db = getDb();
  const one = (sql: string) => Number((db.prepare(sql).get() as Row).n ?? 0);
  return {
    leadsTotal: one('SELECT COUNT(*) n FROM leads'),
    leadsNew: one(`SELECT COUNT(*) n FROM leads WHERE status = 'neu'`),
    leadsMonth: one(`SELECT COUNT(*) n FROM leads WHERE created_at >= date('now','start of month')`),
    revenueMonth: one(`SELECT COALESCE(SUM(price),0) n FROM lead_sales WHERE status='verkauft' AND created_at >= date('now','start of month')`),
    revenueTotal: one(`SELECT COALESCE(SUM(price),0) n FROM lead_sales WHERE status='verkauft'`),
    providersActive: one('SELECT COUNT(*) n FROM providers WHERE active = 1'),
  };
}
