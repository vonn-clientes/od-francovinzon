import test from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { SUPABASE_URL: 'http://base.test', SUPABASE_SERVICE_KEY: 'x', GESTION_KEY: 'gk', ADMIN_KEY: 'ak', SUPABASE_AGENDA_PRIMARY: '1', SUPABASE_WRITES_PRIMARY: '1', AGENDA_ESPEJAR_CALENDAR: '0' });
const { bocaDePaciente, proximoControl, diasDeNota } = await import('../lib/bocaPaciente.js');
const { juntarSeguidos } = await import('../lib/cuentas.js');
const { sinNotas } = await import('../lib/identidadTurno.js');
const { default: disponibilidad } = await import('../api/disponibilidad.js');
const { default: reservar } = await import('../api/reservar.js');
const HOY = '2026-12-28', mov = (fecha, tratamiento, x = {}) => ({ fecha, tratamiento, debe: 0, haber: 0, ...x });
const mira = (movs, turnos = []) => { const b = bocaDePaciente({ movimientos: movs }, { hoy: HOY }); return { b, c: proximoControl(b.historia, b.estado.orto, { hoy: HOY, tieneTurno: false, enCurso: b.enCurso, abierto: b.abierto, turnos }), nombres: b.historia.flatMap((d) => d.trabajos.map((t) => t.nombre)) }; };

test('ortodoncia colocada antes del sistema: con un ajuste reciente sigue en curso', () => {
  const a = mira([mov('10/12/2026', 'Ajuste de ortodoncia')]); assert.equal(a.c.motivo, 'ajuste'); assert.equal(a.c.desde, '2027-01-07'); assert.equal(a.b.ortodoncia.desde, '');
  assert.equal(mira([mov('10/03/2026', 'Ajuste de ortodoncia')]).c.motivo, 'control'); // hace 9 meses: no se afirma
  assert.equal(mira([mov('10/11/2026', 'Ajuste de ortodoncia'), mov('10/12/2026', 'Retiro de ortodoncia')]).c.motivo, 'control');
});
test('la última visita cuenta aunque no esté anotada en la ficha', () => {
  const m = [mov('10/10/2026', 'Ajuste de ortodoncia')]; assert.equal(mira(m, [{ fecha: '2026-12-15', motivo: 'Ajuste de ortodoncia' }]).c.desde, '2027-01-12');
  assert.equal(mira([], [{ fecha: '2026-12-15', motivo: 'Arreglo' }]).c.desde, '2027-06-15'); assert.equal(mira([]).c, null);
});
test('tratamiento sin terminar: 15 días, o lo que anotó el odontólogo; terminado: 6 meses', () => {
  for (const t of ['Apertura de conducto en 26', 'Perno provisorio en 11 mas provisorio', 'Impresiones para corona en 35']) assert.equal(mira([mov('26/12/2026', t)]).c.motivo, 'seguir', t);
  assert.equal(mira([mov('26/12/2026', 'Apertura de conducto en 26')]).c.desde, '2027-01-10');
  assert.equal(mira([mov('26/12/2026', 'Restauracion estetica en 26')]).c.motivo, 'control');
  assert.equal(mira([mov('26/12/2026', 'Restauracion estetica en 26', { proximoTurno: 'Corona en 26, en 3 semanas' })]).c.desde, '2027-01-16');
  assert.equal(mira([mov('26/12/2026', 'Apertura de conducto en 26', { proximoTurno: 'nada' })]).c.motivo, 'control');
  assert.deepEqual(['', 'control', 'en dos meses', 'terminar conducto', '10 días'].map(diasDeNota), [null, 0, 60, 15, 10]);
  assert.ok(!JSON.stringify(mira([mov('26/12/2026', 'Restauracion en 26', { proximoTurno: 'SECRETO' })]).b).includes('SECRETO')); // la nota no le llega al paciente
});
test('lo que solo se anotó no figura como hecho', () => {
  assert.ok(!mira([mov('01/12/2026', 'Lesion de furca, posible extraccion de 36')]).nombres.includes('Extracción'));
  assert.ok(mira([mov('01/12/2026', 'Extraccion de 36')]).nombres.includes('Extracción'));
  assert.ok(!mira([mov('01/12/2026', 'Impresiones para corona en 35')]).nombres.includes('Corona'));
  assert.ok(mira([mov('01/12/2026', 'Cementado de corona en 35')]).nombres.includes('Corona'));
});
test('dos turnos pegados son una visita; separados, no', () => {
  const t = (id, ini, fin, tipo = 'turno') => ({ id, ini, fin, tipo, motivo: 'Arreglo', confirmado: false, puedeCambiar: true });
  const r = juntarSeguidos([t('a', 0, 30), t('b', 30, 60), t('c', 90, 120), t('d', 120, 135, 'sobreturno')]); assert.deepEqual(r.map((x) => x.ids || x.id), [['a', 'b'], 'c', 'd']); assert.equal(r[0].fin, 60); assert.equal(r[0].puedeCambiar, false);
});
test('las notas junto al nombre no se muestran', () => { assert.equal(sinNotas('Perez (Alergica a algo)'), 'Perez'); assert.equal(sinNotas("O'Brien  Gómez"), "O'Brien Gómez"); });

const llamar = async (h, headers, body, query = {}) => { const r = { status(c) { this.c = c; return this; }, json(b) { this.b = b; return this; }, setHeader() {} }; await h({ method: 'POST', headers, body, query }, r); return r; };
test('ver la app de un paciente: solo con la clave de admin y sin escribir nada', async () => {
  const antes = globalThis.fetch, pedidos = []; const R = { consultorio_leer_ficha: { ficha: { campos: { nombre: 'Ana', apellido: 'Paz (nota)', dni: '30.111.222', telefono: '3442111222' }, movimientos: [] } }, consultorio_agenda_buscar_por_dni: [], consultorio_agenda_listar: { turnos: [], bloqueos: [] }, consultorio_vinculos_buscar: {}, consultorio_ficha_visible: false, consultorio_config_leer_varias: {} };
  globalThis.fetch = async (u) => { const n = String(u).split('/rpc/')[1]; pedidos.push(n); return new Response(JSON.stringify(R[n] ?? null), { status: n ? 200 : 500 }); };
  try {
    const ver = (accion, k, x = {}) => llamar(disponibilidad, { 'x-ver-ficha': 'F1', ...(k ? { 'x-prueba-key': k } : {}) }, { accion, ...x }, { cuenta: '1' });
    for (const k of ['', 'mala', 'gk']) { pedidos.length = 0; assert.equal((await ver('yo', k)).c, 401); assert.ok(!pedidos.includes('consultorio_leer_ficha')); }
    const yo = await ver('yo', 'ak'); assert.equal(yo.b.personas[0].completo, 'Ana Paz'); assert.ok(!JSON.stringify(yo.b).includes('nota')); assert.equal((await ver('persona', 'ak')).b.ok, true);
    for (const a of ['eliminar', 'cambiar-clave', 'cambiar-correo', 'foto-perfil', 'agregar-persona', 'quitar-persona', 'datos', 'datos-guardar', 'avisos-sumar', 'salir', 'crear']) { pedidos.length = 0; const r = await ver(a, 'ak', { id: 'yo' }); assert.equal(r.b.ok, false, a); assert.deepEqual(pedidos.filter((n) => /cuenta|aplicar|crear|avisos/.test(n)), [], a); }
    const sin = await llamar(reservar, { 'x-ver-ficha': 'F1', 'x-prueba-key': 'gk' }, { accion: 'charla', cuenta: true }); assert.equal(sin.b.sesion, false);
    const con = await llamar(reservar, { 'x-ver-ficha': 'F1', 'x-prueba-key': 'ak' }, { accion: 'charla', cuenta: true }); assert.equal(con.b.pide, 'motivo');
  } finally { globalThis.fetch = antes; }
});
test('a quién le toca volver: solo sin turno, con la misma regla que la app', async () => {
  const { tocaVolver } = await import('../lib/tocaVolver.js'); const ahora = Date.parse(`${HOY}T12:00:00-03:00`), v = Object.assign(() => '', { delTurno: () => '' });
  const f = (id, dni, movimientos, nombre = 'Ana') => ({ id, nombre, apellido: `P${id} (nota)`, dni, telefono: '3442111222', movimientos }), viejo = [mov('01/11/2026', 'Apertura de conducto en 26')];
  const t = (dni, inicio) => ({ id: dni + inicio, dni, paciente_nombre: 'x', inicio, fin: inicio.replace(':00:00', ':30:00'), motivo: 'Consulta' });
  const l = tocaVolver([f('1', '30111221', viejo), f('2', '30111222', viejo), f('3', '30111223', viejo), f('4', '30111224', [mov('20/12/2026', 'Restauracion en 26')])], [t('30111222', '2027-01-05T10:00:00-03:00'), t('30111223', '2026-12-20T10:00:00-03:00')], v, ahora);
  assert.deepEqual(l.map((x) => [x.paciente, x.motivo, x.desde]), [['P1, Ana', 'seguir', '2026-11-16']]); assert.ok(l[0].telefono);
});
