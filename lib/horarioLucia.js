// El horario que cuenta Lucía en la web: sale de la misma agenda que los turnos (horarios de /admin, feriados y bloqueos).
// La agenda se guarda 5 minutos y casi nunca se espera: si tarda o falla, usa lo último que leyó o el horario de siempre.
import { aMs, diaDe, horaDe, local, DIA, diaCerrado, estadoConsultorio, textoFecha } from './motorTurnos.js';

const HABITUAL = { 0: [], 1: [['08:00', '15:00']], 2: [['08:00', '12:00'], ['15:00', '19:00']], 3: [['08:00', '15:00']], 4: [['08:00', '15:00']], 5: [['08:00', '12:00']], 6: [] };
const NOMBRES = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const SIN_AGENDA = { porDia: new Map(), feriados: new Set(), bloqueos: [] };
// "Sin turnos dados" no alcanza para decir que un día futuro está cerrado: acá solo cuentan fechas fijas, feriados y bloqueos.
const feriado = (ag, fecha) => diaCerrado(ag, fecha, aMs(fecha) - 30 * DIA);
const libreDesde = (ag, ini, fin) => { let t = ini; for (const b of [...ag.bloqueos].sort((x, y) => x.ini - y.ini)) if (b.ini <= t && b.fin > t) t = b.fin; return t < fin ? t : 0; };

export function textoHorario(schedule, agenda, ahora) {
  const ag = agenda || SIN_AGENDA, tramos = (f) => (schedule[local(aMs(f, '12:00')).getUTCDay()] || []).map(([a, b]) => [aMs(f, a), aMs(f, b)]);
  const { abierto, hasta } = estadoConsultorio(schedule, agenda, ahora);
  let estado;
  if (abierto) {
    const fin = aMs(diaDe(ahora), hasta), corte = Math.min(fin, ...ag.bloqueos.filter((b) => b.ini > ahora && b.ini < fin).map((b) => b.ini));
    estado = `ABIERTO ahora (atiende hasta las ${horaDe(corte)})`;
  } else {
    let abre = 0;
    for (let i = 0; i < 30 && !abre; i += 1) {
      const f = diaDe(ahora + i * DIA); if (i ? feriado(ag, f) : agenda ? diaCerrado(ag, f, ahora) : feriado(ag, f)) continue;
      for (const [a, b] of tramos(f)) { const t = Math.max(a, ahora) < b ? libreDesde(ag, Math.max(a, ahora), b) : 0; if (t > ahora) { abre = t; break; } }
    }
    estado = `CERRADO ahora${abre ? ` (vuelve a abrir ${textoFecha(abre, ahora).replace(/^(?!hoy|mañana)/, 'el ').replace(/^(hoy|mañana) .*/, '$1')} a las ${horaDe(abre)})` : ''}`;
  }
  const no = [];
  for (let i = 0; i < 21; i += 1) { const f = diaDe(ahora + i * DIA), l = tramos(f); if (l.length && (feriado(ag, f) || l.every(([a, b]) => !libreDesde(ag, a, b)))) no.push(textoFecha(aMs(f, '12:00'), ahora)); }
  const semana = NOMBRES.map((n, d) => `${n} ${(schedule[d] || []).map((x) => x.join(' a ')).join(' y ') || 'cerrado'}`);
  return {
    abierto,
    ahora: `Ahora es ${textoFecha(ahora, ahora).replace(/^hoy /, '')}, ${horaDe(ahora)} (hora de Argentina). El consultorio está ${estado}.${no.length ? ` En las próximas tres semanas no atiende: ${no.join('; ')}.` : ''} El 24, 25 y 31 de diciembre y el 1 de enero no se atiende, caiga el día que caiga.`,
    semana: [...semana.slice(1), semana[0]].join('; '),
  };
}

const FRESCA = 5 * 60e3, SIRVE = 6 * 3600e3;
let ultima = { t: 0, ag: null }, leyendo = null;
export async function horarioLucia(leer, { ahora = Date.now(), espera = 1200 } = {}) {
  if (Date.now() - ultima.t > FRESCA) {
    leyendo ||= Promise.resolve().then(() => leer(ahora)).then((ag) => { ultima = { t: Date.now(), ag }; }).catch((e) => console.error('horario de Lucía:', e?.message || e)).finally(() => { leyendo = null; });
    // Con una lectura anterior no se espera: se renueva mientras contesta la IA.
    if (Date.now() - ultima.t > SIRVE) { let r; await Promise.race([leyendo, new Promise((ok) => { r = setTimeout(ok, espera); })]); clearTimeout(r); }
  }
  const ag = Date.now() - ultima.t < SIRVE ? ultima.ag : null;
  return textoHorario(ag?.schedule || HABITUAL, ag, ahora);
}
