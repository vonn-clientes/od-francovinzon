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

const DIA = 864e5, sumar = (f, d) => new Date(Date.parse(`${f}T12:00:00Z`) + d * DIA).toISOString().slice(0, 10);
const sinTilde = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// Lo que se anotó no siempre es algo terminado: un "posible" no se hizo, y una impresión o un provisorio no son la corona.
function nombreReal(n, texto) {
  if (n === 'Extracción' && /posible extrac|(hacer|realizar|falta|p\.? ?t\.?|prox\w* turno)[^,;]{0,12}extrac/.test(texto) && !/^extrac/.test(texto)) return '';
  if (n === 'Limpieza' && /presenta\b.*sarro/.test(texto) && !/limp/.test(texto)) return '';
  if (!['Corona', 'Prótesis', 'Contención', 'Placa de descanso'].includes(n)) return n;
  if (/\bimp(res\w*)?\b/.test(texto) && !/cement|coloc|entregu|puse|\bfija\b/.test(texto)) return 'Impresiones';
  return /provis/.test(texto) && n !== 'Contención' && !/definitiv/.test(texto) ? 'Provisorio' : n;
}
// ¿Quedó un tratamiento a mitad de camino en la última visita?
// Lo que el odontólogo anotó para el próximo turno decide primero. El texto nunca le llega al paciente: solo la fecha.
export function diasDeNota(nota) {
  const t = sinTilde(nota).trim(); if (!t) return null;
  const n = { un: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6 }, m = /\b(\d{1,3}|un|una|dos|tres|cuatro|cinco|seis)\s*(dias?|semanas?|mes(?:es)?|anos?)\b/.exec(t);
  if (m) { const d = (n[m[1]] || Number(m[1])) * ({ d: 1, s: 7, m: 30, a: 365 })[m[2][0]]; if (d >= 1 && d <= 400) return d; }
  return /^(nada|no|ninguno|control\b|alta)/.test(t) ? 0 : SEGUIR_DIAS;
}
function quedoAbierto(nombres, texto) {
  if (/\bapert|provis|\bimp(res\w*)?\b|tallad|\bp\.? ?t\b|prox\w* ?t(urno)?s?\b|\bfalta\b/.test(texto)) return true;
  return nombres.some((n) => ['Tratamiento de conducto', 'Perno', 'Impresiones', 'Provisorio'].includes(n)) && !/reconstr|\brest\b|restaur|corona/.test(texto);
}

export function bocaDePaciente(ficha, { pendiente = false, hoy = new Date(Date.now() - 3 * 36e5).toISOString().slice(0, 10) } = {}) {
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
  const dias = new Map(), textos = new Map();
  L.ficha(movs).forEach((l, i) => {
    const f = iso(movs[i]?.fecha);
    if (!f || !l || ['anulado', 'vacio', 'pago', 'plan', 'solo_pendiente'].includes(l.categoria)) return;
    if (!dias.has(f)) dias.set(f, new Map());
    const texto = sinTilde(movs[i]?.tratamiento).trim(); textos.set(f, `${textos.get(f) || ''} ; ${texto}`);
    if (l.categoria === 'otro' && /^ajuste\b/.test(texto) && !/placa|protes/.test(texto)) dias.get(f).set('Ajuste de ortodoncia', new Set());
    for (const t of (l.trabajos || [])) {
      const n = nombreReal(SIMPLE[t.tipo], texto); if (!n) continue;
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
  // La ortodoncia que se colocó antes de usar este sistema no figura como puesta: si lo último fue un ajuste reciente, sigue en curso.
  const ultima = todo.find(([, t]) => ['Ajuste de ortodoncia', 'Colocación de ortodoncia', 'Retiro de ortodoncia', 'Contención'].some((n) => t.has(n)));
  const enCurso = orto.sup || orto.inf || Boolean(ultima && !ultima[1].has('Retiro de ortodoncia') && !ultima[1].has('Contención') && ultima[0] >= sumar(hoy, -150));
  // Resumen de la ortodoncia puesta: se cuenta desde la última colocación registrada.
  let ortodoncia = null;
  if (enCurso) {
    const desde = todo.find(([, t]) => t.has('Colocación de ortodoncia'))?.[0] || '', aj = todo.filter(([f, t]) => t.has('Ajuste de ortodoncia') && f >= desde);
    if (aj.length) ortodoncia = { desde, ajustes: aj.length, ultimo: aj[0][0] };
  }
  const nota = movs.filter((m) => !m.anulado && iso(m.fecha) === todo[0]?.[0]).map((m) => m.proximoTurno).filter(Boolean).at(-1), dias2 = diasDeNota(nota);
  const abierto = todo.length > 0 && (dias2 ?? (quedoAbierto([...todo[0][1].keys()], textos.get(todo[0][0]) || '') ? SEGUIR_DIAS : 0));
  return { estado: { dientes, uniones, orto }, historia, ortodoncia, enCurso, abierto, verPendiente: !!pendiente };
}

// Cuándo le toca volver: ortodoncia en curso → ajuste a las 4 semanas; tratamiento sin terminar → 15 días; si no, control a los 6 meses.
// Cuenta también los turnos a los que ya vino: el consultorio no siempre anota la visita en la ficha.
export const SEGUIR_DIAS = 15;
export function proximoControl(historia, orto, { hoy, tieneTurno, enCurso = false, abierto = false, turnos = [] }) {
  if (tieneTurno) return null;
  const vinos = turnos.filter((t) => t.fecha <= hoy).map((t) => ({ fecha: t.fecha, orto: /ortodoncia/i.test(t.motivo) }));
  const armar = (motivo, texto, desde) => ({ motivo, texto, desde, vencido: desde <= hoy });
  const deOrto = historia.filter((h) => h.trabajos.some((t) => /ortodoncia/i.test(t.nombre) && !/Retiro/.test(t.nombre))).map((h) => h.fecha);
  const reciente = vinos.some((v) => v.orto && v.fecha >= sumar(hoy, -150)) && !historia.some((h) => h.trabajos.some((t) => /Retiro|Contención/.test(t.nombre)));
  if ((orto.sup || orto.inf || enCurso || (reciente && vinos[0]?.orto)) && (deOrto.length || reciente)) {
    const ultimo = [...deOrto, ...vinos.filter((v) => v.orto).map((v) => v.fecha)].sort().at(-1);
    return armar('ajuste', 'ajuste de ortodoncia', sumar(ultimo, 28));
  }
  const ultima = [historia[0]?.fecha, ...vinos.map((v) => v.fecha)].filter(Boolean).sort().at(-1); if (!ultima) return null;
  if (abierto && ultima === historia[0].fecha && ultima >= sumar(hoy, -180)) return armar('seguir', 'seguir con el tratamiento', sumar(ultima, abierto === true ? SEGUIR_DIAS : abierto));
  return armar('control', 'control', sumar(ultima, 182));
}
