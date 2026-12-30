import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'http://base.test'; process.env.SUPABASE_SERVICE_KEY = 'x'; process.env.GESTION_KEY = 'gk'; process.env.ANTHROPIC_API_KEY = 'x';
const { temaDePregunta, anotarPregunta, anotarUso } = await import('../lib/usoApp.js');
const { fechaSugerida } = await import('../lib/cuentas.js');
const { contextoDe, responder } = await import('../lib/asistentePersonal.js');
const { charlar, estadoDeCuenta } = await import('../lib/charlaTurnos.js');
const { prepararAgenda, diaDe, aMs, DIA } = await import('../lib/motorTurnos.js');

const AHORA = aMs('2027-02-01', '09:00'); // lunes
const SCHEDULE = { 1: [['08:00', '15:00']], 2: [['08:00', '12:00'], ['15:00', '19:00']], 3: [['08:00', '15:00']], 4: [['08:00', '15:00']], 5: [['08:00', '12:00']] };

test('cada pregunta cae en su tema', () => {
  const casos = { '¿Cuándo me toca volver?': 'proximo', 'cuando es mi próximo turno': 'proximo', 'Me molesta una muela': 'urgencia', 'cuánto sale un implante?': 'precio', 'Atienden por OSPE?': 'cobertura', '¿Qué se hizo la última vez?': 'historial', 'a qué hora abren': 'horarios', 'quiero sacar un turno': 'turno', 'hola': 'saludo', 'atienden niños?': 'ninos', 'quiero blanquearme los dientes': 'estetica', 'xyz abc': 'otras' };
  for (const [t, tema] of Object.entries(casos)) assert.equal(temaDePregunta(t), tema, t);
});
test('de una pregunta se guarda solo el tema, y si la base falla no se rompe nada', async () => {
  const antes = globalThis.fetch, env = []; globalThis.fetch = async (u, o) => { env.push(o.body); return new Response('{}'); };
  try {
    await anotarPregunta('cuenta', 'Soy Juana Perez, me duele la muela'); assert.deepEqual(JSON.parse(env[0]), { p: { accion: 'pregunta', canal: 'cuenta', tema: 'urgencia' } });
    await anotarPregunta('cuenta', 'gracias'); assert.equal(env.length, 1);
    await anotarUso('c1'); await anotarUso('c1'); assert.equal(env.length, 2);
    await anotarUso('c1', true); await anotarUso('c1', true); await anotarUso('c1'); assert.equal(env.length, 3); assert.deepEqual(JSON.parse(env[2]), { p: { accion: 'visto', id: 'c1', app: true } }); // primero por el navegador y después por la app
    globalThis.fetch = async () => { throw new Error('caída'); }; await anotarUso('c2'); await anotarPregunta('web', 'precio?');
  } finally { globalThis.fetch = antes; }
});

const ag = prepararAgenda({ schedule: SCHEDULE, turnos: [{ ini: aMs('2027-02-03', '08:00'), fin: aMs('2027-02-03', '08:30'), tipo: 'turno' }] });
test('siempre hay una fecha para volver', () => {
  const s = fechaSugerida({ motivo: 'ajuste', texto: 'ajuste de ortodoncia', desde: '2027-02-21', vencido: false }, ag, AHORA); // domingo
  assert.deepEqual([s.motivo, s.desde, s.libre, s.abre], ['ajuste', '2027-02-21', '2027-02-22', '']);
  for (const c of [null, { motivo: 'control', texto: 'control', desde: '2026-10-01', vencido: true }]) { const x = fechaSugerida(c, ag, AHORA); assert.equal(x.desde, '2027-02-01'); assert.ok(x.libre >= '2027-02-01'); }
  const lejos = fechaSugerida({ motivo: 'control', texto: 'control', desde: '2027-07-10', vencido: false }, ag, AHORA); assert.equal(lejos.libre, ''); assert.equal(lejos.abre, '2027-05-11');
  assert.equal(fechaSugerida(null, null, AHORA).desde, '2027-02-01'); // sin agenda también
});
test('Lucía: el contexto lleva la fecha y la marca con fecha llega al botón', async () => {
  const sugerido = { motivo: 'ajuste', texto: 'ajuste de ortodoncia', desde: '2027-02-21', libre: '2027-02-22', abre: '' };
  const r = { persona: { nombre: 'Ana' }, proximos: [], sugerido };
  assert.match(contextoDe(r, { titular: true, ahora: AHORA }), /22\/02\/2027 \(lunes 22 de febrero\).*\[\[TURNO:2027-02-22\]\]/);
  assert.match(contextoDe({ ...r, sugerido: { ...sugerido, libre: '', desde: '2027-07-10', abre: '2027-05-11' } }, { titular: true, ahora: AHORA }), /desde el 11\/05\/2027/);
  const dice = (t) => responder({ contexto: '', mensajes: [], sugerido, fetchImpl: async () => new Response(JSON.stringify({ content: [{ type: 'text', text: t }] })) });
  assert.deepEqual(await dice('Te toca el 22. [[TURNO:2027-02-22]]'), { texto: 'Te toca el 22.', boton: 'turno', fecha: '2027-02-22', motivo: 'ajuste' });
  assert.deepEqual(await dice('Dale. [[TURNO:2027-03-10]]'), { texto: 'Dale.', boton: 'turno', fecha: '2027-03-10', motivo: '' });
  assert.deepEqual(await dice('Que te vea Franco. [[TURNO]]'), { texto: 'Que te vea Franco.', boton: 'turno' });
  assert.deepEqual(await dice('x [[TURNO:2027-99-99]]'), { texto: 'x', boton: 'turno' });
});
const sacar = async (sugerido, pasos = [], turnos = []) => {
  const creados = [], deps = { ahora: AHORA, schedule: SCHEDULE, agenda: async () => ag, paciente: async () => null, buscarConocido: async () => null, turnosDe: async () => turnos, interpretar: async () => null, crear: async (t) => { creados.push(t); return { ok: true, codigo: 'ABC' }; }, fallo: (e) => { throw e; } };
  let r = await charlar({ estado: estadoDeCuenta({ nombre: 'Ana Paz', dni: '30111222', tel: '3442111222', fichaId: 'F1', sugerido }), deps });
  for (const p of pasos) r = await charlar({ estado: r.estado, ...(p === 'primera' ? { valor: String(r.opciones[0].ini) } : p), deps });
  return { r, creados };
};
const dias = (r) => r.opciones.map((o) => diaDe(o.ini));
test('el botón abre los turnos desde la fecha que dijo Lucía, con el motivo elegido', async () => {
  const s = { desde: '2027-02-22', motivo: 'control', elegido: true };
  const a = await sacar(s); assert.equal(dias(a.r)[0], '2027-02-22'); assert.ok(dias(a.r).every((d) => d >= '2027-02-22' && d < '2027-03-08')); assert.match(a.r.mensajes.join(' '), /a partir del lunes 22 de febrero/);
  const b = await sacar(s, [{ valor: 'tarde' }]); assert.ok(dias(b.r).every((d) => d >= '2027-02-22')); // "más a la tarde" no pierde la fecha
  const c = await sacar(s, [{ texto: 'el 10 de febrero' }]); assert.ok(dias(c.r)[0] < '2027-02-22'); // si pide otra, vale la suya
  const d = await sacar(s, ['primera']); assert.equal(d.creados.length, 1); assert.equal(d.creados[0].cuenta, true);
});
test('sin motivo elegido se pregunta; con dolor u otro motivo no se manda lejos', async () => {
  const s = { desde: '2027-02-22', motivo: 'control', elegido: false };
  assert.equal((await sacar(s)).r.pide, 'motivo');
  assert.equal(dias((await sacar(s, [{ valor: 'control' }])).r)[0], '2027-02-22');
  for (const m of ['dolor', 'arreglo']) assert.ok(dias((await sacar(s, [{ valor: m }])).r)[0] < '2027-02-22', m);
  assert.ok(dias((await sacar({ desde: '2027-02-22', motivo: '', elegido: false }, [{ valor: 'dolor' }])).r)[0] < '2027-02-22');
  assert.ok((await sacar({ desde: '2027-04-02', motivo: 'control', elegido: true })).r.opciones.length); // casi en el límite: igual ofrece
  assert.equal((await sacar(null)).r.pide, 'motivo');
});
test('un ajuste nunca se adelanta de las 3 semanas aunque el botón traiga una fecha antes', async () => {
  const t = [{ ini: aMs('2027-01-28', '10:00'), motivo: 'Ajuste de ortodoncia', id: 'a', nombre: 'Ana Paz' }];
  const x = await sacar({ desde: '2027-02-05', motivo: 'ajuste', elegido: true }, [], t); assert.ok(dias(x.r).every((d) => d >= '2027-02-18'), dias(x.r).join());
});
