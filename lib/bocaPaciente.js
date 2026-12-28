// "Mi boca": lo que ve el paciente en su cuenta, a partir de la ficha. Sale de los mismos cálculos que
// el odontograma de /pacientes, pero acá se filtra en el SERVIDOR: nunca viajan montos, saldos, textos
// originales ni diagnósticos. Lo pendiente solo si el odontólogo lo habilitó para esa ficha.
import '../assets/limpieza.js';
import '../assets/odontograma.js';

const SIMPLE = {
  consulta: 'Consulta', restauracion: 'Arreglo', conducto: 'Tratamiento de conducto', extraccion: 'Extracción', perno: 'Perno', corona: 'Corona', protesis: 'Prótesis', implante: 'Implante',
  limpieza: 'Limpieza', raspaje: 'Limpieza profunda', blanqueamiento: 'Blanqueamiento', carilla: 'Carilla', ortodoncia_armado: 'Colocación de ortodoncia', ortodoncia_control: 'Ajuste de ortodoncia',
  ortodoncia_retiro: 'Retiro de ortodoncia', contencion: 'Contención', alineadores: 'Alineadores', placa_descanso: 'Placa de descanso', radiografia: 'Radiografía',
};
// Marcas que son un problema (diagnóstico), aunque figuren como registradas: se tratan como pendientes.
const PROBLEMAS = ['caries', 'resto', 'infeccion', 'sensibilidad', 'fractura', 'movilidad', 'apertura'];
const iso = (f) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : ''; };

export function bocaDePaciente(ficha, { pendiente = false } = {}) {
  const movs = Array.isArray(ficha?.movimientos) ? ficha.movimientos : [];
  const O = globalThis.Odontograma, L = globalThis.Limpieza;
  const est = O.estados(movs, ficha?.odontograma);
  const dientes = {};
  for (const [p, e] of Object.entries(est.dientes)) {
    const hecho = {}, pend = {}, caras = {}, carasPend = {};
    for (const k of Object.keys(e.hecho || {})) { if (!PROBLEMAS.includes(k)) hecho[k] = true; else if (pendiente) pend[k] = true; }
    if (pendiente) for (const k of Object.keys(e.pendiente || {})) pend[k] = true;
    for (const [c, k] of Object.entries(e.caras || {})) { if (k !== 'caries') caras[c] = k; else if (pendiente) carasPend[c] = k; }
    if (pendiente) Object.assign(carasPend, e.carasPend || {});
    if (Object.keys(hecho).length || Object.keys(pend).length) dientes[p] = { pieza: Number(p), hecho, pendiente: pend, caras, carasPend, historia: [] };
  }
  const uniones = (est.uniones || []).filter((u) => pendiente || !u.pendiente).map((u) => ({ tipo: u.tipo, piezas: u.piezas, pendiente: !!u.pendiente }));
  // Historia en palabras simples, una entrada por día.
  const dias = new Map();
  L.ficha(movs).forEach((l, i) => {
    const f = iso(movs[i]?.fecha);
    if (!f || !l || ['anulado', 'vacio', 'pago', 'plan', 'solo_pendiente'].includes(l.categoria)) return;
    if (!dias.has(f)) dias.set(f, new Map());
    for (const t of (l.trabajos || [])) {
      const n = SIMPLE[t.tipo]; if (!n) continue;
      let piezas = (t.piezas || []).map(Number);
      // "Caries en 25" es un hallazgo, no un arreglo hecho: solo cuenta si la pieza figura arreglada.
      if (t.tipo === 'restauracion' && piezas.length) { piezas = piezas.filter((p) => dientes[p]?.hecho.restauracion); if (!piezas.length) continue; }
      // Un "arreglo" suelto después de una corona se lee como prótesis: sin marca en esa pieza, no se afirma.
      if (t.tipo === 'protesis' && piezas.length && !piezas.some((p) => dientes[p])) continue;
      const ps = dias.get(f).get(n) || new Set(); piezas.forEach((p) => ps.add(p)); dias.get(f).set(n, ps);
    }
  });
  const todo = [...dias].filter(([, t]) => t.size).sort((a, b) => (a[0] < b[0] ? 1 : -1));
  const historia = todo.slice(0, 60)
    .map(([fecha, t]) => ({ fecha, trabajos: [...t].map(([nombre, ps]) => ({ nombre, piezas: [...ps] })) }));
  const orto = { sup: !!est.orto?.sup, inf: !!est.orto?.inf, alin: !!est.orto?.alin };
  // Resumen de la ortodoncia puesta: se cuenta desde la última colocación registrada.
  let ortodoncia = null;
  if (orto.sup || orto.inf) {
    const desde = todo.find(([, t]) => t.has('Colocación de ortodoncia'))?.[0] || '', aj = todo.filter(([f, t]) => t.has('Ajuste de ortodoncia') && f >= desde);
    if (aj.length) ortodoncia = { desde, ajustes: aj.length, ultimo: aj[0][0] };
  }
  return { estado: { dientes, uniones, orto }, historia, ortodoncia, verPendiente: !!pendiente };
}

// Aviso de control: ortodoncia puesta → ajuste a las 4 semanas; si no, control a los 6 meses.
export function proximoControl(historia, orto, { hoy, tieneTurno }) {
  if (tieneTurno || !historia.length) return null;
  const sumar = (f, d) => new Date(Date.parse(`${f}T12:00:00Z`) + d * 864e5).toISOString().slice(0, 10);
  const aj = historia.find((h) => h.trabajos.some((t) => /ortodoncia/i.test(t.nombre) && !/Retiro/.test(t.nombre)));
  if ((orto.sup || orto.inf) && aj) { const f = sumar(aj.fecha, 28); return { motivo: 'ajuste', texto: 'ajuste de ortodoncia', desde: f, vencido: f <= hoy }; }
  const f = sumar(historia[0].fecha, 182);
  return { motivo: 'control', texto: 'control', desde: f, vencido: f <= hoy };
}
