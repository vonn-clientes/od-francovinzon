import test from 'node:test';
import assert from 'node:assert/strict';
process.env.GESTION_KEY ||= 'clave-de-prueba';
const M = await import('../lib/motorTurnos.js');
const { buscarConocido, mismoNombre } = await import('../lib/reconocerPaciente.js');
const { charlar, eleccionDeTexto, mismoTelefono } = await import('../lib/charlaTurnos.js');

const AHORA = Date.parse('2026-12-27T19:45:00-03:00'); // domingo
const schedule = { 0: [], 1: [['08:00', '15:00']], 2: [['08:00', '12:00'], ['15:00', '19:00']], 3: [['08:00', '15:00']], 4: [['08:00', '15:00']], 5: [['08:00', '12:00']], 6: [] };
// Días como los de la agenda real: horarios ocupados ("s" = sobreturno). Pacientes inventados.
const DIAS = {
  '2026-12-28': '08:00 08:30 08:45s 09:00 09:30 10:00 10:30 11:00 11:30 12:00 12:30 13:00 13:30 14:00 14:30',
  '2026-12-29': '08:00 08:30 09:00 09:30 10:00 10:30 11:00 11:30 15:00 15:30 16:00 16:30 17:00 17:30 18:00 18:15s 18:30',
  '2026-12-30': '08:00 08:30 09:00 09:30 10:00 10:30 11:00 11:15s 11:30 12:00 12:30 13:00 13:30 14:00 14:30',
  '2027-01-04': '08:00 08:30 09:00 09:30 10:00 10:30 11:00 11:30 12:00 12:30 13:00 13:30',
  '2027-01-05': '08:00 08:30 09:00 09:30 10:30 11:00 11:30 15:00 15:30 16:00 16:30 17:00 17:30 18:30',
  '2027-01-06': '08:00 08:30 09:00 09:30 10:00 10:30 11:00 11:30 12:00 12:30 13:00',
  '2027-01-08': '08:00 08:30 09:00 09:30 10:00 11:00 11:30',
  '2027-01-12': '08:00 08:30 09:00 09:30 10:00 10:30 11:00 15:00 15:30 16:00 16:30 17:00 17:30 18:00',
};
const turnos = () => Object.entries(DIAS).flatMap(([d, l]) => l.split(' ').map((h) => { const s = h.endsWith('s'); const ini = M.aMs(d, h.slice(0, 5)); return { ini, fin: ini + (s ? 15 : 30) * M.MIN, tipo: s ? 'sobreturno' : 'turno' }; }));
const bloqueos = [{ ini: M.aMs('2027-01-01'), fin: M.aMs('2027-01-02') }];
const agenda = (extra = []) => M.prepararAgenda({ turnos: [...turnos(), ...extra], bloqueos, schedule });

test('nunca ofrece 24, 25 ni 31/12, ni un día cercano sin turnos, ni bloqueos', () => {
  for (const motivo of Object.keys(M.MOTIVOS)) {
    const { normales, sobres } = M.horariosValidos(agenda(), { motivo, ahora: AHORA });
    const dias = new Set([...normales, ...sobres].map((h) => h.fecha));
    for (const d of ['2026-12-31', '2027-01-01', '2027-01-07']) assert.ok(!dias.has(d), `${motivo} ofreció ${d}`);
  }
});

test('nunca pisa un turno, respeta horario de atención y franja de cada tratamiento', () => {
  const ag = agenda();
  for (const [motivo, def] of Object.entries(M.MOTIVOS)) {
    const { normales } = M.horariosValidos(ag, { motivo, ahora: AHORA });
    assert.ok(normales.length > 10, motivo);
    for (const h of normales) {
      assert.ok(!turnos().some((t) => t.tipo === 'turno' && t.ini < h.fin && t.fin > h.ini));
      const hh = M.horaDe(h.ini);
      if (['conducto', 'armado'].includes(motivo)) assert.ok(hh >= '09:00' && hh < '17:00', `${motivo} ${hh}`);
      if (motivo === 'extraccion') assert.ok(hh < '17:00');
      if (motivo === 'corona') assert.ok(hh < '12:00' || new Date(h.ini - 3 * 3600e3).getUTCDay() === 2);
      assert.ok(def.agenda);
    }
  }
});

test('sobreturno: adelanta 3 días o más, a los :15/:45 y con topes de 2 por día y 5 por semana', () => {
  const ops = M.elegirOpciones(agenda(), { motivo: 'arreglo', ahora: AHORA });
  assert.equal(ops.length, 3);
  assert.equal(ops[0].tipo, 'sobreturno');
  assert.ok(['15', '45'].includes(M.horaDe(ops[0].ini).slice(3)));
  assert.equal(M.diaDe(ops[0].ini), '2026-12-28');
  assert.equal(ops.filter((o) => o.tipo === 'sobreturno').length, 1);
  assert.equal(M.textoTurno(ops[1].ini, AHORA), 'lunes 4 de enero a las 14:00');
  // Con 2 más esa semana se llega a 5: no se ofrece ninguno.
  const s = (d, h) => { const ini = M.aMs(d, h); return { ini, fin: ini + 15 * M.MIN, tipo: 'sobreturno' }; };
  const llena = agenda([s('2026-12-29', '09:15'), s('2026-12-30', '08:15')]);
  assert.equal(M.horariosValidos(llena, { motivo: 'arreglo', ahora: AHORA }).sobres.filter((h) => h.fecha < '2027-01-03').length, 0);
  // Un tratamiento largo nunca va como sobreturno.
  assert.ok(M.elegirOpciones(agenda(), { motivo: 'conducto', ahora: AHORA }).every((o) => o.tipo === 'turno'));
});

test('aviso mínimo de 2 horas para el mismo día', () => {
  const lunes = Date.parse('2027-01-04T12:30:00-03:00');
  const { normales } = M.horariosValidos(agenda(), { motivo: 'consulta', ahora: lunes });
  assert.equal(M.horaDe(normales[0].ini), '14:30');
});

test('prefiere horarios pegados a otros turnos, sin dejar huecos sueltos', () => {
  const ops = M.elegirOpciones(agenda(), { motivo: 'consulta', ahora: AHORA, sinSobre: true });
  const ag = agenda();
  const { normales } = M.horariosValidos(ag, { motivo: 'consulta', ahora: AHORA });
  for (const o of ops) assert.ok(normales.find((n) => n.ini === o.ini).pegado);
});

// ---------- Charla ----------
const PACIENTES = [
  { nombre: 'Juana Perez', dni: '30111222', tel: '3442111222', fichaId: 'sb-1' },
  { nombre: 'Carlos Alberto Gomez', dni: '28333444', tel: '3442333444', fichaId: 'sb-2' },
];
function mesa({ hist = {}, fallaAgenda = false, ia = null } = {}) {
  const creados = [];
  const deps = {
    ahora: AHORA, schedule, creados,
    agenda: async () => { if (fallaAgenda) throw new Error('sin agenda'); return agenda(creados); },
    paciente: async (dni) => { const p = PACIENTES.find((x) => x.dni === dni); return p ? { nombre: p.nombre, fichaId: p.fichaId, telefonos: [p.tel] } : null; },
    buscarConocido: async (q) => buscarConocido(q, PACIENTES.map((p) => ({ ...p, tel: p.tel || (p.telefonos || [])[0] || '' }))),
    turnosDe: async (dni) => hist[dni] || [],
    interpretar: async () => ia,
    crear: async (t) => { creados.push(t); return { ok: true, codigo: 'ABC234' }; },
  };
  let estado = null, r;
  return { creados, deps, di: async (x, voz = 'guia') => { const e = typeof x === 'string' ? { texto: x } : x; r = await charlar({ estado, ...e, voz, deps }); estado = structuredClone(r.estado); return r; }, get estado() { return estado; } };
}
const v = (valor) => ({ valor });
const hace = (dias, motivo) => ({ ini: AHORA - dias * M.DIA, motivo });

test('paciente conocido: DNI + celular → "¿Sos Juana?" → arreglo → agendado', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('30.111.222');
  let r = await c.di('0344215111222');
  assert.match(r.mensajes[0], /¿Sos Juana Perez\?/);
  r = await c.di(v('si')); assert.equal(r.pide, 'motivo');
  r = await c.di(v('arreglo')); assert.equal(r.opciones.length, 3);
  r = await c.di(v(String(r.opciones[1].ini)));
  assert.equal(r.turno.fecha, '2027-01-04'); assert.equal(c.creados.length, 1);
  assert.deepEqual(c.creados[0].revisar, []); assert.equal(c.creados[0].dni, '30111222');
});

test('con el DNI ajeno y otro celular no se muestra ningún nombre', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('30111222');
  const r = await c.di('3442999888');
  assert.ok(!JSON.stringify([r.mensajes, r.botones]).includes('Juana')); assert.equal(r.pide, 'nombre');
});

test('nombre de una ficha con otro DNI: pide revisar, no dice por qué, y queda marcado', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('30111223'); await c.di('3442555666');
  let r = await c.di('juana perez');
  assert.match(r.mensajes[0], /está bien tu DNI\? Me pasaste 30\.111\.223/); assert.ok(!r.mensajes[0].includes('30.111.222'));
  r = await c.di(v('si')); assert.deepEqual(r.datos.map((x) => x.v), ['3442 55-5666']); await c.di(v('si'));
  r = await c.di(v('consulta')); await c.di(v(String(r.opciones[0].ini)));
  assert.deepEqual(c.creados[0].revisar, ['dni']);
});

test('si corrige el DNI, lo reconoce sin volver a pedir todo', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('30111223'); await c.di('3442111222'); await c.di('Juana Pérez');
  await c.di(v('no')); const r = await c.di('30111222');
  assert.equal(r.pide, 'motivo'); assert.equal(c.estado.nivel, 'tel');
});

test('paciente nuevo que pide un implante: primero va una consulta', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('45222333'); await c.di('3442123456'); await c.di('Ana Ruiz'); await c.di(v('si'));
  let r = await c.di('quiero ponerme un implante');
  assert.match(r.mensajes[0], /consulta/); assert.ok(r.opciones.length);
  r = await c.di(v(String(r.opciones[1].ini)));
  assert.equal(c.creados[0].motivo, 'Consulta'); assert.match(c.creados[0].detalle, /Implante/); assert.equal(c.creados[0].nuevo, true);
});

test('extracción: con consulta en la agenda va directo; si no figura, pregunta y queda marcado', async () => {
  const a = mesa({ hist: { 30111222: [hace(20, 'Consulta')] } });
  await a.di({}); await a.di(v('mi')); await a.di('30111222'); await a.di('3442111222'); await a.di(v('si'));
  assert.ok((await a.di(v('extraccion'))).opciones);
  const b = mesa();
  await b.di({}); await b.di(v('mi')); await b.di('30111222'); await b.di('3442111222'); await b.di(v('si'));
  let r = await b.di(v('extraccion')); assert.match(r.mensajes[0], /¿Ya la tuviste\?/);
  r = await b.di(v('si')); await b.di(v(String(r.opciones[0].ini)));
  assert.deepEqual(b.creados[0].revisar, ['consulta']);
});

test('ajuste de ortodoncia: 4 semanas desde el último', async () => {
  const c = mesa({ hist: { 30111222: [hace(10, 'ajuste de ortdoncia')] } });
  await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3442111222'); await c.di(v('si'));
  const r = await c.di(v('ajuste'));
  assert.ok(r.opciones.every((o) => o.ini >= AHORA + 17 * M.DIA)); assert.match(r.mensajes[0], /4 semanas/);
});

test('ya tiene un turno: avisa y deja cambiar ese', async () => {
  const c = mesa({ hist: { 30111222: [{ ini: AHORA + 5 * M.DIA, motivo: 'Arreglo', codigo: 'XYZ789' }] } });
  await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3442111222');
  const r = await c.di(v('si'));
  assert.match(r.mensajes[0], /Ya tenés un turno/); assert.ok(r.botones.some((b) => b.v === 'link:/t/XYZ789'));
});

test('urgencia con el consultorio cerrado: da el WhatsApp de urgencias y sigue con el turno', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3442111222'); await c.di(v('si'));
  const r = await c.di('tengo la cara hinchada y me duele muchísimo');
  assert.ok(r.enlaces.includes('urgencias')); assert.ok(r.opciones.length);
});

test('si se ocupa justo, ofrece otros; si falla la agenda, manda a WhatsApp', async () => {
  const c = mesa();
  await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3442111222'); await c.di(v('si'));
  const r = await c.di(v('arreglo')); const e = r.opciones[1];
  c.creados.push({ ini: e.ini, fin: e.fin, tipo: 'turno' });
  const r2 = await c.di(v(String(e.ini)));
  assert.ok(!r2.turno); assert.match(r2.mensajes[0], /se ocupó/); assert.ok(!r2.opciones.some((o) => o.ini === e.ini));
  const f = mesa({ fallaAgenda: true });
  await f.di({}); await f.di(v('mi')); await f.di('30111222'); await f.di('3442111222'); await f.di(v('si'));
  assert.deepEqual((await f.di(v('arreglo'))).enlaces, ['whatsapp']);
});

test('Lucía ofrece el horario directo y pide el DNI recién cuando aceptan', async () => {
  const c = mesa(); const L = (t) => c.di(t, 'lucia');
  let r = await L('hola quiero un turno para un arreglo'); assert.equal(r.opciones.length, 3); assert.match(r.mensajes.join(), /sobreturno/);
  r = await L('el lunes 4 a las 14'); assert.match(r.mensajes[0], /^Te agendo el lunes 4 de enero a las 14:00\?$/); r = await L('dale'); assert.equal(r.pide, 'dni');
  await L('30111222'); r = await L('3442 111222'); assert.match(r.mensajes[0], /Sos Juana Perez\?/);
  r = await L('si soy yo'); assert.equal(r.turno.hora, '14:00'); assert.equal(c.creados[0].voz, 'lucia');
});

test('Lucía: pide otro horario con sus palabras', async () => {
  const c = mesa(); const L = (t) => c.di(t, 'lucia');
  await L('necesito turno para una limpieza');
  let r = await L('no puedo, tenés algo un martes a la tarde?');
  assert.ok(r.opciones.every((o) => new Date(o.ini - 3 * 3600e3).getUTCDay() === 2 && M.horaDe(o.ini) >= '12:00'));
  r = await L('el primero'); assert.equal(r.pide, 'dni');
});

test('elección por texto: solo si no hay dudas', () => {
  const o = [{ ini: M.aMs('2026-12-28', '09:15'), tipo: 'sobreturno' }, { ini: M.aMs('2027-01-04', '14:00'), tipo: 'turno' }, { ini: M.aMs('2027-01-05', '10:00'), tipo: 'turno' }];
  for (const [t, i] of [['la 2', 1], ['el segundo', 1], ['a las 10', 2], ['el martes', 2], ['el sobreturno', 0], ['el lunes', -1], ['hay algo el martes?', -1], ['no', -1], ['2 de la tarde me sirve', 1], ['el ultimo', 2], ['el lunes 4 a las 14:00, por favor', 1], ['dale el martes', 2], ['el martes a la mañana', 2],
    // Nombrar un día u hora para decir que no, o para preguntar, nunca elige.
    ['a las 10 no llego', -1], ['el martes trabajo', -1], ['el martes no', -1], ['el martes estoy ocupado', -1], ['cuanto sale el martes', -1], ['a las 10 es muy temprano', -1], ['el martes a la tarde', -1], ['el martes imposible', -1], ['el martes viajo', -1]]) assert.equal(eleccionDeTexto(t, o), i, t);
});

test('teléfonos: compara aunque estén escritos distinto', () => {
  assert.ok(mismoTelefono('+54 9 3442 11-1222', '3442111222')); assert.ok(mismoTelefono('15111222', '3442111222')); assert.ok(!mismoTelefono('', '3442111222'));
});

test('el estado viaja cifrado y no se puede alterar', async () => {
  const { cerrarEstado, abrirEstado, armarIcs } = await import('../lib/turnosOnline.js');
  const t = cerrarEstado({ v: 1, nombre: 'Juana' });
  assert.ok(!Buffer.from(t, 'base64url').toString('latin1').includes('Juana'));
  assert.equal(abrirEstado(t).nombre, 'Juana'); assert.equal(abrirEstado(t.slice(0, -3) + 'AAA'), null); assert.equal(abrirEstado(t, Date.now() + 3 * 3600e3), null);
  const ics = armarIcs({ ini: M.aMs('2027-01-04', '14:00'), fin: M.aMs('2027-01-04', '14:30'), codigo: 'ABC234', base: 'https://odfrancovinzon.vonn.com.ar' });
  assert.match(ics, /DTSTART:20270104T170000Z/); assert.match(ics.replace(/\r\n /g, ''), /\/t\/ABC234/); assert.ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75));
});

test('modo prueba en la web publicada: solo con la clave del panel', async () => {
  const { conModoPrueba, esPrueba } = await import('../lib/turnosOnline.js');
  const ver = (k) => conModoPrueba(async () => esPrueba())({ headers: k ? { 'x-prueba-key': k } : {}, socket: {} });
  assert.equal(await ver(''), false); assert.equal(await ver('otra'), false); assert.equal(await ver(process.env.GESTION_KEY), true);
  assert.equal(esPrueba(), false);
});

test('sí y no como los escribe la gente', async () => {
  const { esSi, esNo } = await import('../lib/charlaTurnos.js');
  for (const t of ['sisi', 'siii', 'Yess', 'sip', 'ajá', 'okey', '👍', 'si, soy yo', 'ya la tuve']) assert.equal(esSi(t), true, t);
  for (const t of ['nono', 'nah', 'todavía no', 'no pero ya hablé']) assert.equal(esNo(t), true, t);
  for (const t of ['siempre me duele', 'nose', 'sigo con dolor', 'noviembre', 'sirve el martes?']) { assert.equal(esSi(t), false, t); assert.equal(esNo(t), false, t); }
});

test('reconocer al paciente: por todos los medios antes de darlo por nuevo', () => {
  const F = [{ nombre: 'Juan Carlos Vinzón', dni: '30111222', tel: '3442111222', fichaId: 'f1' }, { nombre: 'Yésica González', dni: '', tel: '5493442333444', fichaId: 'f2' }, { nombre: 'Pedro Gomez', dni: '40111222', tel: '3442777888', fichaId: 'f3' }];
  const q = (nombre, dni, tel) => buscarConocido({ nombre, dni, tel }, F);
  assert.equal(q('juan vinson', '30112122', '3442999000')?.fichaId, 'f1'); // nombre como suena + DNI con dos números cambiados de lugar
  assert.equal(q('Jesica Gonzales', '35222111', '3442333444')?.seguro, true); // ficha sin DNI: nombre y celular iguales
  assert.equal(q('Juan Carlos Vinzon', '99888777', '3442000111')?.fichaId, 'f1'); // solo el nombre: se pide revisar el DNI
  assert.equal(q('Lucas Gomez', '40111223', '3442777888'), null); // hermano: mismo celular, DNI seguido, otro nombre
  assert.equal(q('Ana Ruiz', '45222333', '3442123456'), null);
  assert.equal(q('Juan', '30111222', '3442111222') === null || q('Juan', '30111222', '3442111222').seguro === false, true);
  assert.equal(mismoNombre('Maria Lopez', 'Mario Lopez'), true); assert.equal(mismoNombre('Ana Lopez', 'Eva Lopez'), false);
});
test('un paciente viejo con el DNI mal escrito no queda como nuevo; alguien que no está, sí', async () => {
  const a = mesa(); await a.di({}); await a.di(v('mi')); await a.di('30111322'); await a.di('3442111222');
  let r = await a.di('Juana Peres'); assert.match(r.mensajes[0], /está bien tu DNI/); await a.di(v('si')); r = await a.di(v('consulta')); await a.di(v(String(r.opciones[0].ini)));
  assert.equal(a.creados[0].nuevo, false); assert.deepEqual(a.creados[0].revisar, ['dniFicha']); assert.equal(a.creados[0].dni, '30111222'); assert.equal(a.creados[0].dniEscrito, '30111322');
  const b = mesa(); r = await b.di({}); assert.ok(!r.botones.some((x) => /nuevo/i.test(x.t))); await b.di(v('mi')); await b.di('45222333'); await b.di('3442123456'); r = await b.di('Ana Ruiz'); assert.deepEqual(r.datos.map((x) => x.v), ['Ana Ruiz', '45.222.333', '3442 12-3456']); await b.di(v('si')); r = await b.di(v('consulta')); await b.di(v(String(r.opciones[0].ini)));
  assert.equal(b.creados[0].nuevo, true); assert.deepEqual(b.creados[0].revisar, []);
});

test('nombre y apellido por separado: dos casilleros en la web, dos mensajes con Lucía', async () => {
  const a = mesa(); await a.di({}); await a.di(v('mi')); await a.di('45222333'); await a.di('3442123456');
  await a.di({ nombre: 'ana maría', apellido: 'de la ruiz' }); await a.di(v('si')); let r = await a.di(v('consulta')); await a.di(v(String(r.opciones[0].ini)));
  assert.equal(a.creados[0].nombre, 'Ana María De La Ruiz'); assert.equal(a.creados[0].pila, 'Ana María'); assert.equal(a.creados[0].apellido, 'De La Ruiz');
  const b = mesa(); await b.di('quiero una consulta', 'lucia'); await b.di('el 4', 'lucia'); await b.di('si', 'lucia'); await b.di('45222333', 'lucia'); r = await b.di('3442123456', 'lucia'); assert.equal(r.pide, 'nombre');
  r = await b.di('soy Ana Ruiz', 'lucia'); assert.equal(r.pide, 'apellido'); r = await b.di('Ruiz', 'lucia');
  assert.match(r.mensajes[0], /DNI 45\.222\.333\nCelular 3442 12-3456/); r = await b.di('si, esta todo bien', 'lucia'); assert.ok(r.turno); assert.equal(b.creados[0].nombre, 'Ana Ruiz'); assert.equal(b.creados[0].pila, 'Ana');
});

test('celular mal escrito: con DNI y nombre lo reconoce, relee el celular y no muestra el guardado', async () => {
  const c = mesa(); await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3442111223');
  let r = await c.di('Juana Perez'); assert.match(r.mensajes[0], /celular/); assert.deepEqual(r.datos.map((x) => x.v), ['3442 11-1223']); assert.ok(!JSON.stringify([r.mensajes, r.datos]).includes('1222'));
  r = await c.di(v('tel')); assert.equal(r.pide, 'tel'); r = await c.di('3442111222');
  assert.equal(r.pide, 'motivo'); assert.equal(c.estado.nivel, 'tel'); assert.equal(c.estado.fichaId, 'sb-1'); assert.deepEqual(c.estado.revisar, []);
  const d = mesa(); await d.di({}); await d.di(v('mi')); await d.di('30111222'); await d.di('3442999888'); await d.di('Juana Perez'); r = await d.di(v('si'));
  assert.equal(r.pide, 'motivo'); assert.equal(d.estado.fichaId, 'sb-1'); assert.deepEqual(d.estado.revisar, ['cel']); // celular nuevo de verdad
});
test('característica mal: si el resto coincide, se guarda el celular bueno', async () => {
  const c = mesa(); await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3424111222'); await c.di(v('si'));
  assert.equal(c.estado.tel, '3442111222');
  assert.match((await (async () => { const d = mesa(); await d.di({}); await d.di(v('mi')); await d.di('30111222'); return d.di('4442111222'); })()).mensajes[0], /Revisá el celular/);
});
test('nombre mal escrito con el DNI bien: es la misma persona', async () => {
  const c = mesa(); await c.di({}); await c.di(v('mi')); await c.di('28333444'); await c.di('3442333445'); await c.di('Carlos Gomes'); const r = await c.di(v('si'));
  assert.equal(r.pide, 'motivo'); assert.equal(c.estado.fichaId, 'sb-2');
});
test('hermanos: mismo celular y DNI seguido nunca se unen', () => {
  const F = [{ nombre: 'Martin Lopez', dni: '50111222', tel: '3442111222', fichaId: 'm' }];
  const x = buscarConocido({ nombre: 'Martina Lopez', dni: '50111223', tel: '3442111222' }, F); assert.ok(!x?.casi && !x?.seguro);
  const y = buscarConocido({ nombre: 'Martina Lopez', dni: '50111223', tel: '3442111222' }, [{ ...F[0], dni: '' }]); assert.ok(!y?.seguro);
  assert.equal(buscarConocido({ nombre: 'Martín López', dni: '50111223', tel: '3442111221' }, F).casi, true);
});
test('datos releídos: corrige uno sin perder los otros; Lucía entiende con palabras o con el número nuevo', async () => {
  const c = mesa(); await c.di({}); await c.di(v('mi')); await c.di('45222333'); await c.di('3442123456'); await c.di({ nombre: 'Ana', apellido: 'Ruiz' });
  let r = await c.di(v('no')); assert.deepEqual(r.botones.map((b) => b.v), ['dni', 'tel', 'nombre']); r = await c.di(v('dni')); assert.equal(r.pide, 'dni');
  r = await c.di('45222334'); assert.deepEqual(r.datos.map((d) => [d.k, d.v]).slice(0, 3), [['Nombre', 'Ana'], ['Apellido', 'Ruiz'], ['DNI', '45.222.334']]); r = await c.di(v('si')); assert.equal(r.pide, 'motivo'); assert.equal(c.estado.nuevo, true);
  const l = mesa(); await l.di('quiero una consulta', 'lucia'); await l.di('el 4', 'lucia'); await l.di('si', 'lucia'); await l.di('45222333', 'lucia'); await l.di('3442123456', 'lucia'); await l.di('Ana', 'lucia'); await l.di('Ruiz', 'lucia');
  r = await l.di('no, el celular es 3442123457', 'lucia'); assert.match(r.mensajes[0], /3442 12-3457/); r = await l.di('no el dni esta mal', 'lucia'); assert.equal(r.pide, 'dni');
  r = await l.di('45222339', 'lucia'); r = await l.di('esta todo bien', 'lucia'); assert.ok(r.turno); assert.equal(l.creados[0].tel, '3442123457'); assert.equal(l.creados[0].dni, '45222339');
});

test('correo mal escrito: se sugiere el bueno y no se toca uno que está bien', async () => {
  const { readFile } = await import('node:fs/promises'); const w = {}; new Function('window', 'document', 'HTMLInputElement', await readFile(new URL('../assets/correo.js', import.meta.url), 'utf8'))(w, { addEventListener() {} }, class {});
  for (const [mal, bien] of [['ana@gmial.com', 'ana@gmail.com'], ['ana@gmail.con', 'ana@gmail.com'], ['ana@gmail', 'ana@gmail.com'], ['ana@hotmal.com', 'ana@hotmail.com'], ['ana@yahoo.com.a', 'ana@yahoo.com.ar'], ['ana ruiz@gmail.com', 'anaruiz@gmail.com'], ['ana,r@gmail,com', 'ana.r@gmail.com'], ['anagmail.com', 'ana@gmail.com'], ['ana@estudio.con', 'ana@estudio.com']]) assert.equal(w.Correo.sugerir(mal), bien, mal);
  for (const ok of ['ana@gmail.com', 'ana@yahoo.com.ar', 'ana@uade.edu.ar', 'ana@vonn.com.ar', 'ana@estudiovinzon.com', 'ana@mail.com', 'ana@hotmail.es', 'ana@live.com.ar', 'ana@inta.gob.ar', '']) assert.equal(w.Correo.sugerir(ok), '', ok);
});

const conocida = async (c) => { await c.di({}); await c.di(v('mi')); await c.di('30111222'); await c.di('3442111222'); await c.di(v('si')); return c.di(v('arreglo')); };
test('elegir escribiendo se confirma antes; tocar el horario agenda directo', async () => {
  const c = mesa(); await conocida(c);
  let r = await c.di('el lunes 4'); assert.equal(c.creados.length, 0); assert.match(r.mensajes[0], /¿Te agendo el lunes 4 de enero a las 14:00\?/); assert.deepEqual(r.botones.map((b) => b.v), ['si', 'no']);
  r = await c.di(v('no')); assert.equal(r.opciones.length, 3); assert.equal(c.creados.length, 0);
  await c.di('el lunes 4'); r = await c.di('el lunes no, trabajo'); assert.ok(!r.turno); assert.ok(r.opciones.every((o) => new Date(o.ini - 3 * 3600e3).getUTCDay() !== 1));
  const d = mesa(); await conocida(d); await d.di('el lunes 4'); r = await d.di('si, dale'); assert.equal(r.turno.hora, '14:00');
  const e = mesa(); r = await conocida(e); r = await e.di(v(String(r.opciones[1].ini))); assert.ok(r.turno);
  const l = mesa(); await l.di('necesito una limpieza', 'lucia'); r = await l.di('El segundo', 'lucia'); assert.equal(r.pide, 'dni'); // el botón de Lucía
});
test('después de "¿Te agendo...?", solo un sí claro agenda', async () => {
  for (const t of ['si pero mejor a la tarde', 'ya no puedo', 'si, otro dia', 'dale, el martes', 'bueno a ver que otros hay', 'no', 'cuanto sale?']) { const c = mesa(); await conocida(c); await c.di('el lunes 4'); assert.ok(!(await c.di(t)).turno, t); assert.equal(c.creados.length, 0, t); }
  for (const t of ['si', 'dale', 'si por favor', '👍', 'si, el lunes 4']) { const c = mesa(); await conocida(c); await c.di('el lunes 4'); assert.ok((await c.di(t)).turno, t); }
});
test('31/12, 1/1 y sábados: dice que ese día no se atiende', async () => {
  for (const t of ['el 31 de diciembre', 'el 1 de enero', 'el 2/1', 'un sábado']) { const c = mesa(); await conocida(c); const r = await c.di(t); assert.match(r.mensajes[0], /^Ese día no se atiende/, t); assert.ok(r.opciones.length, t); }
});
test('tope de 3 pendientes: no se saltea reusando un estado viejo', async () => {
  const hist = { 30111222: [] }, c = mesa({ hist }); let r = await conocida(c); const viejo = c.estado;
  hist[30111222] = [4, 5, 6].map((n) => ({ ini: AHORA + n * M.DIA, motivo: 'Arreglo', nombre: 'Juana Perez' }));
  r = await charlar({ estado: viejo, ...v(String(r.opciones[1].ini)), voz: 'guia', deps: c.deps }); assert.ok(!r.turno); assert.equal(c.creados.length, 0); assert.match(r.mensajes[0], /varios turnos pendientes/);
});
test('preferencias: lo que no puede no se ofrece, y los rangos de fechas', () => {
  const ahora = M.aMs('2026-12-30', '10:00'), f = (d) => M.aMs(d);
  for (const [t, p] of [
    ['no puedo a la mañana', { franja: 'tarde' }], ['a la mañana no puedo', { franja: 'tarde' }], ['trabajo a la tarde', { franja: 'mañana' }], ['salgo de trabajar a la tarde', { franja: 'tarde' }], ['a la mañana trabajo y a la tarde puedo', { franja: 'tarde' }],
    ['el martes no puedo', { diasNo: [2] }], ['no puedo los lunes', { diasNo: [1] }], ['lunes y martes no puedo', { diasNo: [1, 2] }], ['el martes no', { diasNo: [2] }], ['no puedo, ¿tenés un martes?', { dias: [2] }], ['no me sirve ninguno tenes algo el martes', { dias: [2] }], ['el lunes no puedo, el martes si', { dias: [2], diasNo: [1] }],
    ['hoy no puedo', { fechasNo: ['2026-12-30'] }], ['mañana no puedo', { fechasNo: ['2026-12-31'] }], ['no puedo antes de las 10', { minDesde: 600 }], ['no puedo esta semana', { desde: f('2027-01-04') }], ['no puedo la semana que viene', { desde: f('2027-01-11') }],
    ['antes del 15', { hasta: f('2027-01-15') }], ['hasta el 10', { hasta: f('2027-01-11') }], ['la semana del 13', { desde: f('2027-01-11'), hasta: f('2027-01-18') }], ['entre el 5 y el 8', { desde: f('2027-01-05'), hasta: f('2027-01-09') }], ['después del 10', { desde: f('2027-01-10') }], ['el 5', { desde: f('2027-01-05'), hasta: f('2027-01-06') }], ['15/12', { desde: f('2027-12-15'), hasta: f('2027-12-16') }],
    ['mañana a la mañana', { franja: 'mañana', desde: f('2026-12-31'), hasta: f('2027-01-01') }], ['me duele y no puedo dormir', {}],
  ]) assert.deepEqual(M.preferenciasDeTexto(t, ahora), p, t);
});
test('feriados de respaldo: trasladables y Pascua de cualquier año', async () => {
  const { feriadosDeRespaldo, obtenerFeriadosAnio } = await import('../lib/feriados.js'), md = (y) => feriadosDeRespaldo(y).map((x) => x.fecha.slice(5));
  for (const d of ['02-16', '02-17', '04-03', '06-15', '08-17', '10-12', '11-23']) assert.ok(md(2026).includes(d), `2026 ${d}`);
  for (const d of ['02-08', '02-09', '03-26', '06-21', '08-16', '10-11', '11-20']) assert.ok(md(2027).includes(d), `2027 ${d}`);
  const antes = globalThis.fetch; globalThis.fetch = async () => new Response('[]');
  try { assert.ok((await obtenerFeriadosAnio(2031)).length > 10); } finally { globalThis.fetch = antes; }
});
