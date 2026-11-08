import fs from 'node:fs/promises';
import path from 'node:path';
import { UPLOAD_DIR } from '@/lib/db';

const TYPES: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic' };

// Geschützt durch die Middleware (/admin/*).
export async function GET(_req: Request, ctx: { params: Promise<{ lead: string; file: string }> }) {
  const { lead, file } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(lead) || !/^[0-9a-f]{16}\.(jpg|png|webp|heic)$/.test(file)) return new Response('Not found', { status: 404 });
  try {
    const buf = await fs.readFile(path.join(UPLOAD_DIR, lead, file));
    return new Response(new Uint8Array(buf), { headers: { 'content-type': TYPES[file.split('.').pop()!], 'cache-control': 'private, max-age=3600' } });
  } catch {
    return new Response('Not found', { status: 404 });
  }
}
