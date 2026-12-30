// A quién le toca volver y no tiene turno. Usa la misma regla que ve el paciente en su app (lib/bocaPaciente.js),
// así el consultorio y el paciente nunca leen cosas distintas. Solo arma la lista: el mensaje lo manda una persona.
import { bocaDePaciente, proximoControl } from './bocaPaciente.js';
import { armarResolver } from './vinculosFicha.js';
import { diaDe } from './motorTurnos.js';
import { sinNotas } from './identidadTurno.js';
import { telefonoParaWhatsApp } from './googleCalendar.js';

const ORDEN = { seguir: 0, ajuste: 1, control: 2 };
const QUE = { seguir: 'Seguir su tratamiento', ajuste: 'Ajuste de ortodoncia', control: 'Control' };
// Las fichas que ya tienen un turno por venir.
export function fichasConTurno(fichas, turnos, vinculo, ahora = Date.now()) {
  const de = resolver(fichas, vinculo);
  return new Set(turnos.filter((t) => Date.parse(t.fin) > ahora).map((t) => de({ id: t.id, dni: t.dni, nombre: t.paciente_nombre, telefono: t.telefono })).filter(Boolean));
}
const resolver = (fichas, vinculo) => armarResolver(fichas.map((f) => ({ fichaId: f.id, dni: f.dni, nombre: f.nombre, apellido: f.apellido, telefono: f.telefono })), vinculo);
export function tocaVolver(fichas, turnos, vinculo, ahora = Date.now()) {
  const hoy = diaDe(ahora), de = resolver(fichas, vinculo), porFicha = new Map();
  for (const t of turnos) { const id = de({ id: t.id, dni: t.dni, nombre: t.paciente_nombre, telefono: t.telefono }); if (id) { if (!porFicha.has(id)) porFicha.set(id, []); porFicha.get(id).push(t); } }
  const lista = [];
  for (const f of fichas) {
    const ts = porFicha.get(f.id) || []; if (ts.some((t) => Date.parse(t.fin) > ahora)) continue;
    const b = bocaDePaciente({ movimientos: f.movimientos }, { hoy }), vinos = ts.map((t) => ({ fecha: diaDe(Date.parse(t.inicio)), motivo: /orto|ajus|brack|brak/i.test(t.motivo || '') ? 'Ajuste de ortodoncia' : String(t.motivo || '') })).sort((x, y) => (x.fecha < y.fecha ? 1 : -1));
    const c = proximoControl(b.historia, b.estado.orto, { hoy, tieneTurno: false, enCurso: b.enCurso, abierto: b.abierto, turnos: vinos }); if (!c?.vencido) continue;
    const nombre = sinNotas(f.nombre), apellido = sinNotas(f.apellido); if (!nombre && !apellido) continue;
    lista.push({ paciente: `${apellido}, ${nombre}`.replace(/^, |, $/g, ''), nombre: nombre.split(' ')[0], motivo: c.motivo, que: QUE[c.motivo], desde: c.desde, dias: Math.round((Date.parse(hoy) - Date.parse(c.desde)) / 864e5), telefono: telefonoParaWhatsApp(f.telefono) || '' });
  }
  return lista.sort((a, b) => ORDEN[a.motivo] - ORDEN[b.motivo] || b.dias - a.dias);
}
