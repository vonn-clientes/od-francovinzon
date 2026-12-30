// Feriados argentinos — fuente: api.argentinadatos.com (la MISMA API que ya usa el
// dashboard de /admin para el dólar blue: gratis, sin key, sin registro — requisito $0
// del proyecto). Respuesta: [{ fecha: "YYYY-MM-DD", tipo: "inamovible"|"trasladable"|
// "puente"|"no laborable", nombre }].
//
// Cache en memoria del proceso (24h): los feriados cambian una vez por año, no tiene
// sentido releer. Fallback seguro: si la API no responde, devuelve lista vacía y no
// reintenta por 24h — un feriado es informativo, nunca puede tumbar el panel ni la
// agenda.
const FERIADOS_CACHE = new Map(); // year -> { ts, data }
const FERIADOS_CACHE_MS = 24 * 60 * 60 * 1000;
const FIJOS = [['01-01', 'Año Nuevo'], ['03-24', 'Día de la Memoria'], ['04-02', 'Día del Veterano y de los Caídos en la Guerra de Malvinas'], ['05-01', 'Día del Trabajador'], ['05-25', 'Revolución de Mayo'], ['06-20', 'Día de la Bandera'], ['07-09', 'Día de la Independencia'], ['12-08', 'Inmaculada Concepción'], ['12-25', 'Navidad']];
const TRASLADABLES = [['06-17', 'Paso a la Inmortalidad de Güemes'], ['08-17', 'Paso a la Inmortalidad de San Martín'], ['10-12', 'Respeto a la Diversidad Cultural'], ['11-20', 'Soberanía Nacional']];

// Los nacionales de cualquier año, por si la API no contesta. Los puentes no: los decide el gobierno cada año.
export function feriadosDeRespaldo(year) {
  const mas = (f, n) => new Date(Date.parse(`${f}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
  // Pascua (calendario gregoriano): de ahí salen Carnaval y Viernes Santo.
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  const pascua = `${year}-${String(Math.floor(n / 31)).padStart(2, '0')}-${String((n % 31) + 1).padStart(2, '0')}`;
  const lista = [...FIJOS.map(([md, nombre]) => [`${year}-${md}`, nombre]), [mas(pascua, -48), 'Carnaval'], [mas(pascua, -47), 'Carnaval'], [mas(pascua, -2), 'Viernes Santo'],
    // Martes y miércoles pasan al lunes anterior; jueves y viernes, al siguiente (ley 27.399).
    ...TRASLADABLES.map(([md, nombre]) => { const f = `${year}-${md}`; return [mas(f, { 2: -1, 3: -2, 4: 4, 5: 3 }[new Date(`${f}T12:00:00Z`).getUTCDay()] || 0), nombre]; })];
  return lista.map(([fecha, nombre]) => ({ fecha, tipo: 'inamovible', nombre })).sort((x, y) => x.fecha.localeCompare(y.fecha));
}

export async function obtenerFeriadosAnio(year) {
  const cache = FERIADOS_CACHE.get(year);
  if (cache && Date.now() - cache.ts < FERIADOS_CACHE_MS) return cache.data;
  try {
    const res = await fetch(`https://api.argentinadatos.com/v1/feriados/${year}`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) throw new Error(`status ${res.status}`);
    const data = await res.json();
    const lista = Array.isArray(data) ? data : [];
    if (!lista.length) throw new Error('lista vacía'); // el año todavía no está cargado: se usa el respaldo
    FERIADOS_CACHE.set(year, { ts: Date.now(), data: lista });
    return lista;
  } catch (err) {
    console.error('[feriados] no se pudieron obtener feriados:', err?.message || err);
    // Reintenta a los 10 minutos; mientras, lo último que se leyó o los nacionales calculados.
    const data = cache?.data?.length ? cache.data : feriadosDeRespaldo(year);
    FERIADOS_CACHE.set(year, { ts: Date.now() - FERIADOS_CACHE_MS + 10 * 60 * 1000, data });
    return data;
  }
}

// Devuelve { fecha, tipo, nombre } | null si dateStr ("YYYY-MM-DD") es feriado.
export async function esFeriado(dateStr) {
  const year = Number(String(dateStr || '').slice(0, 4));
  if (!year) return null;
  const feriados = await obtenerFeriadosAnio(year);
  return feriados.find((f) => f.fecha === dateStr) || null;
}
