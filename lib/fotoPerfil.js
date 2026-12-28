// Foto de perfil del paciente. Vive en el bucket PRIVADO `pacientes-archivos`, con un hash del DNI como
// nombre (fijo: no depende de claves que rotan). Así la ven la cuenta (/cuenta) y la ficha (/pacientes) sin tabla nueva y sin exponer el documento.
import { createHash } from 'node:crypto';
const BUCKET = 'pacientes-archivos', CARPETA = 'perfil';
const dig = (x) => String(x || '').replace(/\D/g, '');
export function nombreFoto(dni) {
  const d = dig(dni); if (!/^\d{7,8}$/.test(d)) return '';
  return `${createHash('sha256').update(`foto-perfil|${d}`).digest('hex').slice(0, 40)}.jpg`;
}
// Cuadrada y achicada en el teléfono (JPEG). Más grande que esto no es una foto de perfil.
export function fotoValida(b64) {
  if (typeof b64 !== 'string' || b64.length < 400 || b64.length > 700_000 || !/^[A-Za-z0-9+/]+=*$/.test(b64)) return null;
  const b = Buffer.from(b64, 'base64'); return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff ? b : null;
}
async function almacen(ruta, op = {}) {
  const root = String(process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY;
  return fetch(`${root}/storage/v1/object/${ruta}`, { ...op, headers: { apikey: key, Authorization: `Bearer ${key}`, ...op.headers }, signal: AbortSignal.timeout(6000) });
}
export async function guardarFotoPerfil(dni, buffer) {
  const n = nombreFoto(dni); if (!n) throw new Error('DNI inválido');
  const r = await almacen(`${BUCKET}/${CARPETA}/${n}`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'max-age=0' }, body: buffer });
  if (!r.ok) throw new Error(`foto: HTTP ${r.status}`);
}
export async function leerFotoPerfil(dni) {
  const n = nombreFoto(dni); if (!n) return null;
  const r = await almacen(`${BUCKET}/${CARPETA}/${n}`, { cache: 'no-store' });
  if (r.status === 400 || r.status === 404) return null; if (!r.ok) throw new Error(`foto: HTTP ${r.status}`);
  return Buffer.from(await r.arrayBuffer());
}
export async function borrarFotoPerfil(dni) {
  const n = nombreFoto(dni); if (!n) return;
  const r = await almacen(BUCKET, { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefixes: [`${CARPETA}/${n}`] }) });
  if (!r.ok) throw new Error(`foto: HTTP ${r.status}`);
}
// Qué fotos hay, con su versión (para no pedir una por una ni mostrar una vieja).
export async function listarFotosPerfil() {
  const m = new Map();
  for (let offset = 0; ; offset += 1000) {
    const r = await almacen(`list/${BUCKET}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prefix: CARPETA, limit: 1000, offset }) });
    if (!r.ok) throw new Error(`fotos: HTTP ${r.status}`);
    const l = await r.json(); l.forEach((x) => m.set(x.name, String(Date.parse(x.updated_at) || 1))); if (l.length < 1000) return m;
  }
}
export function mandarFoto(res, b) {
  if (!b) return res.status(404).json({ ok: false });
  res.setHeader('Content-Type', 'image/jpeg'); res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Cache-Control', 'private, max-age=86400');
  return res.status(200).send(b);
}
