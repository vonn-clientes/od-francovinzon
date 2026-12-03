// Guardia de Supabase: si Supabase rechaza la clave principal (401/403), reintenta solo
// con la clave de respaldo y avisa a Fausto (Gestión24 → Errores y arreglos + Telegram).
//
// Por qué existe: el 3/12/2026 Supabase empezó a rechazar las claves sb_secret_ sin que
// nadie tocara nada y las fichas dejaron de cargar. Con dos claves en Vercel
// (SUPABASE_SERVICE_KEY y SUPABASE_SERVICE_KEY_RESPALDO, de tipos distintos: una legacy
// "service_role" y una "sb_secret_"), si una deja de andar el consultorio sigue con la otra.
//
// Se instala envolviendo fetch una sola vez por instancia (import con efecto secundario
// al principio de cada función de /api). Solo toca pedidos a SUPABASE_URL; el resto de
// los fetch pasan sin cambios. Nunca tira: si algo de la guardia falla, devuelve la
// respuesta original.

import { avisarVonn } from './avisoVonn.js';

function esSupabase(url) {
  const base = process.env.SUPABASE_URL;
  return Boolean(base) && typeof url === 'string' && url.startsWith(base);
}

function conClave(init, clave) {
  const h = new Headers(init.headers || {});
  h.set('apikey', clave);
  h.set('Authorization', `Bearer ${clave}`);
  return { ...init, headers: h };
}

async function avisar(texto) {
  console.error(`[guardia-supabase] ${texto}`);
  try {
    const { logAlerta } = await import('./adminConfig.js');
    await logAlerta({ endpoint: 'supabase', detalle: 'clave', mensaje: texto });
  } catch {}
  await avisarVonn('supabase-clave', texto, 'Aviso automático (guardia de Supabase)');
}

const fetchOriginal = globalThis.__fetchSinGuardia || globalThis.fetch;

if (!globalThis.__guardiaSupabase && typeof fetchOriginal === 'function') {
  globalThis.__guardiaSupabase = true;
  globalThis.__fetchSinGuardia = fetchOriginal;

  globalThis.fetch = async function fetchConGuardia(input, init = {}) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : null;
    const r = await fetchOriginal(input, init);
    try {
      if (!esSupabase(url) || (r.status !== 401 && r.status !== 403)) return r;
      const principal = process.env.SUPABASE_SERVICE_KEY;
      const respaldo = process.env.SUPABASE_SERVICE_KEY_RESPALDO;
      const cuerpoReusable = init.body == null || typeof init.body === 'string' || init.body instanceof Uint8Array || init.body instanceof ArrayBuffer;
      if (!respaldo || respaldo === principal || !cuerpoReusable) {
        await avisar(`URGENTE: Supabase rechaza la clave del consultorio (error ${r.status}) y no hay clave de respaldo que funcione. Las fichas y la agenda no cargan. Revisar SUPABASE_SERVICE_KEY en Vercel.`);
        return r;
      }
      const r2 = await fetchOriginal(input, conClave(init, respaldo));
      if (r2.ok) {
        await avisar(`Supabase rechazó la clave principal del consultorio (error ${r.status}). El sistema sigue andando con la clave de respaldo, pero hay que revisar SUPABASE_SERVICE_KEY en Vercel.`);
      } else {
        await avisar(`URGENTE: Supabase rechaza las DOS claves del consultorio (errores ${r.status} y ${r2.status}). Las fichas y la agenda no cargan.`);
      }
      return r2;
    } catch {
      return r;
    }
  };
}

export {};
