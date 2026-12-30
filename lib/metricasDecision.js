// Métricas de /admin pensadas para decidir algo (recurso=decisiones). Cálculo puro: recibe las fichas ya leídas,
// los datos de consultorio_metricas_decision y la hora. Si falta esa función, salen solo las que usan las fichas.
import '../assets/limpieza.js';
import { bocaDePaciente } from './bocaPaciente.js';
import { armarResolver } from './vinculosFicha.js';
import { tocaVolver } from './tocaVolver.js';
import { diaDe, horaDe, aMs, DIA, MIN } from './motorTurnos.js';
import { palabrasNombre, sinNotas } from './identidadTurno.js';
import { normalizarDni } from './pacientesSheet.js';
import { telefonoParaWhatsApp } from './googleCalendar.js';
import { parsearImporteAR, efectoMov } from './cuentaSaldo.js';

const SIN_VINCULO = Object.assign(() => '', { delTurno: () => '' });
const NO_CLINICO = ['anulado', 'vacio', 'pago', 'plan', 'solo_pendiente'];
const iso = (f) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(f || '').trim()); return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : /^\d{4}-\d{2}-\d{2}/.test(String(f || '')) ? String(f).slice(0, 10) : ''; };
const sumar = (f, d) => new Date(Date.parse(`${f}T12:00:00Z`) + d * DIA).toISOString().slice(0, 10);
const entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DIA);
const semana = (f) => new Date(`${f}T12:00:00Z`).getUTCDay();
const mediana = (xs) => { const a = [...xs].sort((x, y) => x - y), m = a.length >> 1; return !a.length ? null : a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2); };
const anulado = (m) => m.anulado || /^\[ANULADO\]/.test(m.tratamiento || '');
const pisa = (a, b) => a.ini < b.fin && a.fin > b.ini;
const nombreDe = (f) => `${sinNotas(f.nombre)} ${sinNotas(f.apellido)}`.trim();
const persona = (f) => ({ ficha: f.id, nombre: nombreDe(f) || 'Sin nombre', telefono: telefonoParaWhatsApp(f.telefono) || '' });

// Días en que se hizo algo en la boca. Un pago o la deuda de una ficha de papel no son una visita.
export function visitasClinicas(f, hoy) {
  const movs = f.movimientos || [], dias = new Map();
  globalThis.Limpieza.ficha(movs).forEach((l, i) => {
    const d = iso(movs[i].fecha);
    if (!l || !d || d > hoy || anulado(movs[i]) || movs[i].saldoAnterior || NO_CLINICO.includes(l.categoria)) return;
    dias.set(d, dias.get(d) || (l.trabajos || []).some((t) => /^ortodoncia|contencion|alineadores/.test(t.tipo)));
  });
  return [...dias].map(([fecha, orto]) => ({ fecha, orto })).sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
}

// ---------- 1. Lugares vacíos ----------
const rangosDe = (f, schedule) => (schedule[semana(f)] || []).map(([a, b]) => ({ ini: aMs(f, a), fin: aMs(f, b) }));
export function lugaresVacios({ turnos, bloqueos, schedule, slotMinutes, ahora }) {
  const hoy = diaDe(ahora), normales = turnos.filter((t) => t.tipo !== 'sobreturno'), dias = [], sinTurnos = [];
  for (let i = 0; i < 14; i++) {
    const fecha = sumar(hoy, i), libres = []; let lugares = 0;
    for (const r of rangosDe(fecha, schedule)) for (let ini = r.ini; ini + slotMinutes * MIN <= r.fin; ini += slotMinutes * MIN) {
      const s = { ini, fin: ini + slotMinutes * MIN }; if (ini <= ahora || bloqueos.some((b) => pisa(b, s))) continue;
      lugares += 1; if (!normales.some((t) => pisa(t, s))) libres.push(horaDe(ini));
    }
    if (!lugares) continue;
    // Un día sin ningún turno dado seguramente no se trabaja: se pregunta, no se cuenta como vacío.
    if (!turnos.some((t) => diaDe(t.ini) === fecha)) sinTurnos.push(fecha); else dias.push({ fecha, lugares, libres });
  }
  return { total: dias.reduce((a, d) => a + d.libres.length, 0), dias, sinTurnos };
}

// ---------- 3. Deuda por edad ----------
// Cada pago cancela lo más viejo primero. Lo de la ficha de papel es anterior a todo: su fecha es la de anotación.
export function deudaDeFicha(movimientos, hoy) {
  const r = { ARS: { impagos: [], recuperado: 0, aFavor: 0 }, USD: { impagos: [], recuperado: 0, aFavor: 0 }, sinCotizacion: 0 }, mes = hoy.slice(0, 7);
  const pagar = (mon, monto, fecha) => {
    const c = r[mon]; let queda = monto;
    while (queda > 0.004 && c.impagos.length) {
      const d = c.impagos[0], usa = Math.min(queda, d.monto); d.monto -= usa; queda -= usa;
      if (fecha.slice(0, 7) === mes && fecha <= hoy && (d.papel || (d.fecha && entre(d.fecha, fecha) > 30))) c.recuperado += usa;
      if (d.monto <= 0.004) c.impagos.shift();
    }
    c.aFavor += Math.max(0, queda);
  };
  const cargar = (mon, monto, fecha, papel) => {
    const c = r[mon], usa = papel ? 0 : Math.min(c.aFavor, monto); c.aFavor -= usa; if (monto - usa <= 0.004) return;
    const d = { fecha, monto: monto - usa, papel }; if (!papel) { c.impagos.push(d); return; }
    const i = c.impagos.findIndex((x) => !x.papel); c.impagos.splice(i < 0 ? c.impagos.length : i, 0, d);
    const adelanto = c.aFavor; c.aFavor = 0; pagar(mon, adelanto, '');
  };
  const orden = (movimientos || []).filter((m) => !anulado(m)).map((m, i) => ({ m, i, fecha: iso(m.fecha) })).sort((a, b) => (a.fecha === b.fecha ? a.i - b.i : a.fecha < b.fecha ? -1 : 1));
  for (let i = 0; i < orden.length;) {
    // Dentro de un mismo día, primero lo que se hizo y después lo que se pagó.
    const dia = []; const f = orden[i].fecha; while (i < orden.length && orden[i].fecha === f) dia.push(orden[i++].m);
    const ef = dia.map((m) => ({ m, e: efectoMov(m, 0) }));
    for (const { m, e } of ef) { if (e.debe > 0) cargar(e.mDebe, e.debe, f, m.saldoAnterior === true); if (e.acreditado < 0) cargar(e.destino, -e.acreditado, f, false); }
    for (const { m, e } of ef) { if (e.acreditado > 0) pagar(e.destino, e.acreditado, f); if (e.debe < 0) pagar(e.mDebe, -e.debe, f); if (!e.acreditado && parsearImporteAR(m.haber) > 0) r.sinCotizacion += 1; }
  }
  return r;
}
const TRAMOS = [['hasta30', 30], ['hasta90', 90], ['hasta180', 180], ['mas180', Infinity]];
export function deudaPorEdad(fichas, hoy) {
  const cero = () => ({ hasta30: 0, hasta90: 0, hasta180: 0, mas180: 0, papel: 0, sinFecha: 0 }), out = { ARS: cero(), USD: cero(), recuperado: { ARS: 0, USD: 0 }, sinCotizacion: 0, lista: [] };
  for (const f of fichas) {
    const d = deudaDeFicha(f.movimientos, hoy), vieja = { ARS: 0, USD: 0 }; let desde = '', papel = false; out.sinCotizacion += d.sinCotizacion;
    for (const mon of ['ARS', 'USD']) {
      out.recuperado[mon] += d[mon].recuperado;
      for (const x of d[mon].impagos) {
        const dias = x.fecha ? Math.max(0, entre(x.fecha, hoy)) : 0, tramo = x.papel ? 'papel' : !x.fecha ? 'sinFecha' : TRAMOS.find(([, n]) => dias <= n)[0];
        out[mon][tramo] += x.monto;
        if (x.papel || dias > 90) { vieja[mon] += x.monto; if (x.papel) papel = true; else if (!desde || x.fecha < desde) desde = x.fecha; }
      }
    }
    if (vieja.ARS > 0 || vieja.USD > 0) out.lista.push({ ...persona(f), ars: Math.round(vieja.ARS), usd: Math.round(vieja.USD), desde, papel });
  }
  for (const o of [out.ARS, out.USD, out.recuperado]) for (const k of Object.keys(o)) o[k] = Math.round(o[k]);
  out.lista.sort((a, b) => b.ars - a.ars || b.usd - a.usd); out.personas = out.lista.length; out.lista = out.lista.slice(0, 40);
  return out;
}

// ---------- 4. Trabajos sin precio ----------
export function sinPrecio(fichas, hoy) {
  const lista = [];
  for (const f of fichas) for (const m of f.movimientos || []) {
    if (m.cobertura !== 'a_completar' || anulado(m) || parsearImporteAR(m.debe)) continue;
    const fecha = iso(m.fecha); lista.push({ ...persona(f), trabajo: String(m.tratamiento || '').slice(0, 80), fecha, dias: fecha ? Math.max(0, entre(fecha, hoy)) : null });
  }
  return { total: lista.length, lista: lista.sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1)).slice(0, 40) };
}

// ---------- 6. Ocupación por día y franja ----------
export const FRANJAS = [['Hasta las 10', 0, 10], ['De 10 a 12', 10, 12], ['De 12 a 15', 12, 15], ['Desde las 15', 15, 24]];
const MINIMO_FECHAS = 6;
// Minutos de `r` tapados por la unión de `xs`: un sobreturno encima de un turno no cuenta dos veces.
function tapado(r, xs) {
  let total = 0, hasta = r.ini;
  for (const x of xs.filter((y) => pisa(y, r)).sort((a, b) => a.ini - b.ini)) { const a = Math.max(x.ini, hasta), b = Math.min(x.fin, r.fin); if (b > a) { total += b - a; hasta = b; } }
  return total;
}
export function ocupacionPorFranja({ turnos, bloqueos, schedule, ahora, semanas = 8 }) {
  const hoy = diaDe(ahora), celdas = {};
  for (let i = 1; i <= semanas * 7; i++) {
    const fecha = sumar(hoy, -i); const delDia = turnos.filter((t) => diaDe(t.ini) === fecha); if (!delDia.length) continue;
    FRANJAS.forEach(([, a, b], j) => {
      let abierto = 0, usado = 0;
      for (const r of rangosDe(fecha, schedule)) {
        const x = { ini: Math.max(r.ini, aMs(fecha) + a * 60 * MIN), fin: Math.min(r.fin, aMs(fecha) + b * 60 * MIN) }; if (x.fin <= x.ini) continue;
        const cerrado = bloqueos.filter((y) => pisa(y, x)), tapa = tapado(x, cerrado);
        abierto += x.fin - x.ini - tapa; usado += tapado(x, [...cerrado, ...delDia]) - tapa;
      }
      if (abierto <= 0) return;
      const c = (celdas[`${semana(fecha)}|${j}`] ||= { dia: semana(fecha), franja: j, abierto: 0, usado: 0, fechas: 0 }); c.abierto += abierto; c.usado += usado; c.fechas += 1;
    });
  }
  return { franjas: FRANJAS.map(([n]) => n), celdas: Object.values(celdas).map((c) => ({ dia: c.dia, franja: c.franja, fechas: c.fechas, porcentaje: c.fechas >= MINIMO_FECHAS ? Math.round((c.usado / c.abierto) * 100) : null })).sort((a, b) => a.dia - b.dia || a.franja - b.franja) };
}

// ---------- 7. Volvieron dentro de los 8 meses ----------
const VUELTA = 243;
export function retencion(visitas, hoy) {
  // El último mes en el que TODOS ya tuvieron 8 meses para volver.
  const mes = sumar(`${sumar(hoy, -VUELTA).slice(0, 7)}-01`, -1).slice(0, 7);
  const g = { primera: { total: 0, volvieron: 0 }, conocidos: { total: 0, volvieron: 0 } }, lista = [];
  for (const { f, vs } of visitas) {
    if (vs.some((v) => v.orto)) continue;
    const v = vs.find((x) => x.fecha.startsWith(mes)); if (!v) continue;
    const k = vs[0] === v ? 'primera' : 'conocidos'; g[k].total += 1;
    if (vs.some((x) => { const d = entre(v.fecha, x.fecha); return d >= 14 && d <= VUELTA; })) g[k].volvieron += 1; else if (vs.at(-1).fecha.startsWith(mes)) lista.push({ ...persona(f), fecha: vs.at(-1).fecha });
  }
  const total = g.primera.total + g.conocidos.total;
  return { mes, total, volvieron: g.primera.volvieron + g.conocidos.volvieron, grupos: g, pocos: total < 30, lista: lista.slice(0, 40) };
}

const DETALLE = /^(.+?)\s+—\s+(\d{4}-\d{2}-\d{2})\s+(\d{1,2}:\d{2})/;
export function leerDetalle(t) { const m = DETALLE.exec(String(t || '').trim()); return m ? { nombre: m[1].trim(), ini: aMs(m[2], m[3].padStart(5, '0')) } : null; }

export function metricasDecision({ fichas = [], datos = null, vinculo = SIN_VINCULO, schedule = {}, slotMinutes = 30, ahora = Date.now(), excluir = [] }) {
  const hoy = diaDe(ahora), fuera = new Set(excluir.map(normalizarDni).filter(Boolean)), esPrueba = (dni) => fuera.has(normalizarDni(dni));
  const todas = fichas; fichas = fichas.filter((f) => !esPrueba(f.dni));
  const visitas = fichas.map((f) => ({ f, vs: visitasClinicas(f, hoy) }));
  const salida = { hoy, deuda: deudaPorEdad(fichas, hoy), sinPrecio: sinPrecio(fichas, hoy), retencion: retencion(visitas, hoy) };
  if (!datos) return salida;

  const cuentas = (datos.cuentas || []).filter((c) => !esPrueba(c.dni)), crudos = (datos.turnos || []).map((t) => ({ ...t, ini: Date.parse(t.inicio), fin: Date.parse(t.fin), finIso: t.fin }));
  const bloqueos = (datos.bloqueos || []).map((b) => ({ ini: Date.parse(b.inicio), fin: Date.parse(b.fin) }));
  // El registro de actividad solo tiene el nombre: las pruebas del dueño se sacan por los nombres de sus DNI.
  const gente = (datos.cuentas || []).flatMap((c) => [c, ...(c.personas || [])]);
  const nombresPrueba = new Set([...crudos.map((t) => [t.dni, t.paciente_nombre]), ...todas.map((f) => [f.dni, nombreDe(f)]), ...gente.map((c) => [c.dni, `${c.nombre} ${c.apellido}`])].filter(([d]) => esPrueba(d)).map(([, n]) => palabrasNombre(n || '')).filter(Boolean));
  const prueba = (t) => esPrueba(t.dni) || (!normalizarDni(t.dni) && nombresPrueba.has(palabrasNombre(t.paciente_nombre || '')));
  // Un turno de prueba igual tapa el lugar: solo se saca de lo que cuenta personas.
  const vigentes = crudos.filter((t) => !t.cancelado), deGente = vigentes.filter((t) => !prueba(t));
  const resolver = armarResolver(fichas.map((f) => ({ fichaId: f.id, dni: f.dni, nombre: f.nombre, apellido: f.apellido, telefono: f.telefono })), vinculo);
  const quien = (t) => resolver({ id: t.id, dni: t.dni, nombre: t.paciente_nombre, telefono: t.telefono });
  const porFicha = new Map(fichas.map((f) => [f.id, f])), proximo = new Map(), sueltos = new Set();
  for (const t of deGente.filter((x) => x.ini > ahora).sort((a, b) => a.ini - b.ini)) { const id = quien(t); if (!id) sueltos.add(palabrasNombre(t.paciente_nombre || '')); else if (!proximo.has(id)) proximo.set(id, t.ini); }
  // Ante un turno sin ficha con el mismo nombre no se le escribe a nadie: puede ser esa persona.
  const tieneTurno = (f) => proximo.has(f.id) || sueltos.has(palabrasNombre(nombreDe(f)));

  // 1
  const paraVolver = tocaVolver(fichas, deGente.map((t) => ({ ...t, fin: t.finIso })), vinculo, ahora).filter((x) => x.telefono);
  salida.vacios = { ...lugaresVacios({ turnos: vigentes, bloqueos, schedule, slotMinutes, ahora }), llamar: paraVolver.slice(0, 40) };

  // 2
  const atendidos = visitas.filter(({ vs }) => vs.length && vs.at(-1).fecha > sumar(hoy, -30)), grupos = { orto: { total: 0, con: 0 }, seguir: { total: 0, con: 0 }, control: { total: 0, con: 0 } }, sinTurno = [];
  for (const { f, vs } of atendidos) {
    const b = bocaDePaciente({ movimientos: f.movimientos }, { hoy }), g = b.enCurso ? 'orto' : b.abierto ? 'seguir' : 'control', con = tieneTurno(f);
    grupos[g].total += 1; if (con) grupos[g].con += 1; else if (g !== 'control') sinTurno.push({ ...persona(f), grupo: g, fecha: vs.at(-1).fecha });
  }
  salida.sinProximo = { atendidos: atendidos.length, grupos, total: grupos.orto.total + grupos.seguir.total, con: grupos.orto.con + grupos.seguir.con, lista: sinTurno.sort((a, b) => (a.fecha < b.fecha ? -1 : 1)) };

  // 5
  const clave = (n, ini) => `${palabrasNombre(n)}|${ini}`, porId = new Map(), porClave = new Map(), sobres = new Set(), eventos = datos.eventos || [];
  for (const t of crudos) { porId.set(String(t.id), t); if (t.evento) porId.set(t.evento, t); const k = clave(t.paciente_nombre || '', t.ini); if (!porClave.has(k) || t.cancelado) porClave.set(k, t); }
  for (const e of eventos) if (e.tipo === 'sobreturno_creado') { const d = leerDetalle(e.detalle); if (d) sobres.add(clave(d.nombre, d.ini)); }
  const cancelaciones = new Map(); let sinDato = 0;
  for (const e of eventos) {
    if (e.tipo !== 'turno_cancelado') continue;
    // Ayelén cancela desde la agenda y queda anotado el id del turno, no el nombre.
    const suelto = porId.get(String(e.detalle || '').trim()), d = suelto ? { nombre: suelto.paciente_nombre || '', ini: suelto.ini } : leerDetalle(e.detalle);
    if (!d || !Number.isFinite(d.ini)) { sinDato += 1; continue; }
    const k = clave(d.nombre, d.ini), t = suelto || porClave.get(k) || { paciente_nombre: d.nombre };
    if (prueba(t) || nombresPrueba.has(palabrasNombre(d.nombre))) continue;
    cancelaciones.set(k, { ...d, t, cuando: Date.parse(e.cuando), sobre: t.tipo === 'sobreturno' || sobres.has(k), ficha: quien(t) });
  }
  const mismo = (c, t) => (c.ficha && quien(t) === c.ficha) || palabrasNombre(t.paciente_nombre || '') === palabrasNombre(c.nombre), lugar = slotMinutes * MIN;
  let tardias = 0, rellenadas = 0, total = 0; const volver = new Map();
  for (const c of [...cancelaciones.values()].sort((a, b) => b.cuando - a.cuando)) {
    const aviso = c.ini - c.cuando; if (aviso < 0) continue; // cancelado después de la hora: es limpieza de la agenda
    const suyos = deGente.filter((t) => mismo(c, t)), s = { ini: c.ini, fin: c.ini + lugar };
    const f = porFicha.get(c.ficha), quienEs = c.ficha || palabrasNombre(c.nombre);
    if (c.cuando > ahora - 60 * DIA && !volver.has(quienEs) && !suyos.some((t) => t.ini > c.cuando) && !(f && (tieneTurno(f) || visitasClinicas(f, hoy).some((v) => v.fecha > diaDe(c.cuando))))) {
      volver.set(quienEs, { ficha: c.ficha || '', nombre: c.nombre || (f ? nombreDe(f) : ''), telefono: telefonoParaWhatsApp(c.t.telefono || f?.telefono || '') || '', fecha: diaDe(c.ini) });
    }
    // Cambió de hora en el mismo día, era un sobreturno o después se cerró: no quedó un hueco.
    if (c.sobre || suyos.some((t) => diaDe(t.ini) === diaDe(c.ini)) || bloqueos.some((b) => pisa(b, s))) continue;
    total += 1; if (aviso >= DIA || c.ini > ahora) continue;
    tardias += 1; if (vigentes.some((t) => t.tipo !== 'sobreturno' && pisa(t, s))) rellenadas += 1;
  }
  const primero = Math.min(...eventos.map((e) => Date.parse(e.cuando)).filter(Number.isFinite), ahora);
  salida.cancelaciones = { desde: diaDe(primero), total, tardias, rellenadas, sinDato, pocos: tardias < 20, lista: [...volver.values()] };

  // 6
  salida.ocupacion = ocupacionPorFranja({ turnos: vigentes, bloqueos, schedule, ahora });

  // 8
  const canales = { online: [], consultorio: [] }, cuando = { abierto: 0, fueraDeHora: 0, cerrado: 0 };
  for (const e of eventos) {
    const t = Date.parse(e.cuando), d = leerDetalle(e.detalle);
    if (e.tipo === 'turno_cancelado' || !(t > ahora - 90 * DIA) || !d || nombresPrueba.has(palabrasNombre(d.nombre))) continue;
    const online = /^paciente/.test(e.actor || ''); if (d.ini >= t) canales[online ? 'online' : 'consultorio'].push(Math.floor((d.ini - t) / DIA));
    if (!online) continue;
    const m = { ini: t, fin: t + 1 }, rangos = rangosDe(diaDe(t), schedule), cierre = bloqueos.some((b) => pisa(b, m));
    cuando[!rangos.length || cierre ? 'cerrado' : rangos.some((r) => pisa(r, m)) ? 'abierto' : 'fueraDeHora'] += 1;
  }
  const pedidos = cuando.abierto + cuando.fueraDeHora + cuando.cerrado;
  salida.online = { total: pedidos, ...cuando, diasOnline: mediana(canales.online), diasConsultorio: mediana(canales.consultorio), pocos: pedidos < 30 };

  // 9
  const conApp = new Map();
  for (const c of cuentas) for (const d of [c.dni, ...(c.personas || []).map((x) => x.dni)]) { const k = normalizarDni(d), antes = conApp.get(k); if (k) conApp.set(k, { usa: antes?.usa || Boolean(c.visto && String(c.visto).slice(0, 10) > sumar(hoy, -30)), verificada: antes?.verificada || c.verificada !== false }); }
  const conDni = atendidos.filter(({ f }) => normalizarDni(f.dni)), con = conDni.map(({ f }) => conApp.get(normalizarDni(f.dni))).filter(Boolean);
  const ofrecer = conDni.filter(({ f }) => !conApp.has(normalizarDni(f.dni)) && proximo.has(f.id)).map(({ f }) => ({ ...persona(f), ini: proximo.get(f.id) })).sort((a, b) => a.ini - b.ini);
  salida.app = { atendidos: conDni.length, sinDni: atendidos.length - conDni.length, con: con.length, usan: con.filter((x) => x.usa).length, sinVerificar: con.filter((x) => !x.verificada).length, pocos: conDni.length < 20,
    lista: ofrecer.slice(0, 40).map(({ ini, ...x }) => ({ ...x, fecha: diaDe(ini), hora: horaDe(ini) })) };
  return salida;
}
