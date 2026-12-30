// Freno para quien prueba claves de los paneles (/gestion, /pacientes, /admin). Cuenta solo claves equivocadas y
// distintas por conexión: una pestaña vieja que repite la misma no suma. Nunca puede dejar afuera al consultorio:
// la conexión que ya entró con la clave buena no se frena, y si la base no contesta se deja pasar como siempre.
import { createHash } from 'node:crypto';
import { isValidGestionKey } from './googleCalendar.js';
import { isValidAdminKey } from './adminAuth.js';

const MAX = 30, VENTANA_S = 600;
const conocidas = new Map(), frenadas = new Map(), vistas = new Set();
const sha = (x) => createHash('sha256').update(x).digest('hex');
const ipDe = (req) => String(req.headers?.['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();

async function dentroDelTope(ip) {
  const url = String(process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return true;
  try {
    const r = await fetch(`${url}/rest/v1/rpc/consultorio_cuenta_limite`, { method: 'POST', headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_clave: sha(`clave-panel|${ip}`), p_max: MAX, p_segundos: VENTANA_S, p_sumar: true }), signal: AbortSignal.timeout(1500) });
    return !r.ok || (await r.json()) !== false;
  } catch { return true; }
}

export const conFreno = (fn) => async (req, res) => {
  const claves = [req.headers?.['x-gestion-key'], req.query?.key, req.body?.key, req.query?.code && req.query.state].filter(Boolean).map(String);
  const ip = ipDe(req);
  if (!claves.length || !ip) return fn(req, res);
  const frenada = () => (frenadas.get(ip) || 0) > Date.now() && !conocidas.has(ip);
  // Mismo 401 que una clave equivocada: no le avisa a nadie que está frenado.
  const cortar = () => res.status(401).json({ success: false, error: 'unauthorized' });
  if (claves.some((k) => isValidGestionKey(k) || isValidAdminKey(k))) {
    if (frenada()) return cortar();
    if (conocidas.size > 2000) conocidas.clear();
    conocidas.set(ip, true);
    return fn(req, res);
  }
  if (frenada()) return cortar();
  const huella = sha(`${ip}|${claves.join('|')}`);
  if (!conocidas.has(ip) && !vistas.has(huella)) {
    if (vistas.size > 5000) vistas.clear();
    vistas.add(huella);
    if (!(await dentroDelTope(ip))) { if (frenadas.size > 5000) frenadas.clear(); frenadas.set(ip, Date.now() + VENTANA_S * 1000); return cortar(); }
  }
  return fn(req, res);
};
