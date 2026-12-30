import test from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { GESTION_KEY: 'gk', ADMIN_KEY: 'ak', TURNOS_PRUEBA: '1', SUPABASE_URL: 'http://base.test', SUPABASE_SERVICE_KEY: 'x', AI_API_KEY: 'x', AI_BASE_URL: 'http://ia.test', AI_MODEL: 'm' });
const { reemplazo, esBasura } = await import('../lib/cuidadoLucia.js');
const { taparDatos } = await import('../lib/ia.js');
const { textoHorario, horarioLucia } = await import('../lib/horarioLucia.js');
const { prepararAgenda, aMs } = await import('../lib/motorTurnos.js');
const { validarOdontograma } = await import('../lib/interpreteOdontograma.js');
const { cerrarEstado, abrirEstado } = await import('../lib/turnosOnline.js');
const { default: asistente } = await import('../api/asistente.js');

test('Lucía: respuestas que no pueden llegar al paciente', () => {
  for (const [t, r] of [['Tomá ibuprofeno 600 cada 8 horas.', /remedio/], ['Podés tomar un paracetamol y descansar.', /remedio/], ['Amoxicilina 500, una por día', /remedio/], ['La limpieza sale $20.000.', /precio/], ['Cuesta unos 80 mil pesos', /precio/], ['Sale 45.000 aproximadamente', /precio/], ['Listo, te agendé el lunes a las 10.', /no está agendado/], ['Listo, no te preocupes, te anoté.', /no está agendado/], ['Tu turno quedó confirmado.', /no está agendado/], ['{}', /no te pude/], ['{"reply":"hola"}', /no te pude/], ['null', /no te pude/], ['```json', /no te pude/]]) assert.match(reemplazo(t), r, t);
  for (const t of ['No puedo indicarte remedios ni dosis, eso lo ve Franco. [[WHATSAPP]]', 'No tomes antibióticos por tu cuenta.', 'Si podés tomar ibuprofeno te lo tiene que decir Franco.', 'El precio depende de cada caso. Escribile a Ayelén [[WHATSAPP]]', 'Si si! Trabajamos con Federada 25 y OSPE.', 'Hoy atendemos de 08:00 a 15:00. El teléfono es 03442 45-7764.', 'Franco se recibió en 1999.', 'Cuando el turno quede agendado te llega el link.', '¿Querés que te agende un turno?', 'Tu turno todavía no está agendado.', 'Los ajustes son cada 4 semanas.', 'Cepillate 2 veces por día, 2 minutos.', 'Dale', '[[TURNO:limpieza]]', 'Dale, venite tranqui. [[URGENCIAS]]', 'Mirá https://x.com/obras-sociales/']) assert.equal(reemplazo(t), '', t);
  assert.equal(reemplazo('Ya tenés turno agendado el 05/01 a las 9.', { cuenta: true }), ''); assert.match(reemplazo('Listo, te cancelé el turno.', { cuenta: true }), /no puedo sacar/);
  assert.ok(esBasura('') && esBasura('<html>') && !esBasura('Sí, atendemos.'));
});

test('Lucía: a la IA no le llega quién es', () => {
  for (const [t, r] of [['Hola soy Juana Perez dni 30111222 tomo anticoagulantes', 'Hola soy [nombre] dni [número] tomo anticoagulantes'], ['me llamo juana perez, cuanto sale?', 'me llamo [nombre], cuanto sale?'], ['mi hijo se llama Tomás de la Vega y tiene caries', 'mi hijo se llama [nombre] y tiene caries'], ['llamame al (3442) 556677 o a ana.ruiz@mail.com.ar', 'llamame al [número] o a [correo]'], ['mi numero es 556677', 'mi numero es [número]']]) assert.equal(taparDatos(t), r);
  for (const t of ['soy alérgica a la penicilina', 'soy paciente de Franco', 'soy diabética y tengo miedo', 'sale $200000?', 'salía 20.000', 'el 12/01 a las 10:30', 'me duele la 36']) assert.equal(taparDatos(t), t);
});

const schedule = { 0: [], 1: [['08:00', '15:00']], 2: [['08:00', '12:00'], ['15:00', '19:00']], 3: [['08:00', '15:00']], 4: [['08:00', '15:00']], 5: [['08:00', '12:00']], 6: [] };
test('Lucía: el horario sigue los feriados y bloqueos de la agenda', async () => {
  const turno = (d, h) => ({ ini: aMs(d, h), fin: aMs(d, h) + 18e5, tipo: 'turno' });
  const ag = prepararAgenda({ schedule, feriados: ['2027-02-08', '2027-02-09'], turnos: [turno('2027-02-05', '09:00'), turno('2027-02-10', '11:00'), turno('2027-02-11', '09:00')], bloqueos: [{ ini: aMs('2027-02-10', '08:00'), fin: aMs('2027-02-10', '10:00') }, { ini: aMs('2027-02-11', '13:00'), fin: aMs('2027-02-11', '15:00') }] });
  const lunes = textoHorario(schedule, ag, aMs('2027-02-08', '10:00'));
  assert.equal(lunes.abierto, false); assert.match(lunes.ahora, /CERRADO ahora \(vuelve a abrir el miércoles 10 de febrero a las 10:00\)/); assert.match(lunes.ahora, /no atiende: hoy lunes 8 de febrero; mañana martes 9 de febrero\./);
  assert.match(textoHorario(schedule, ag, aMs('2027-02-11', '09:30')).ahora, /ABIERTO ahora \(atiende hasta las 13:00\)/);
  assert.match(textoHorario(schedule, null, aMs('2027-01-04', '07:00')).ahora, /vuelve a abrir hoy a las 08:00/);
  assert.match(lunes.semana, /martes 08:00 a 12:00 y 15:00 a 19:00;.*domingo cerrado$/);
  // Si la agenda no contesta, no se queda esperando.
  const t0 = Date.now(); const h = await horarioLucia(() => new Promise(() => {}), { espera: 50 }); assert.ok(h.semana && Date.now() - t0 < 1000);
});

test('odontograma: siempre muestra la pregunta y respeta listo:false', () => {
  const cambios = [{ pieza: 36, marca: 'corona', estado: 'hecho', caras: [] }];
  const a = validarOdontograma({ listo: true, pregunta: '¿Cuál?', cambios }), b = validarOdontograma({ listo: false, pregunta: '', cambios });
  assert.deepEqual([a.listo, a.pregunta], [false, '¿Cuál?']); assert.equal(b.listo, false); assert.ok(b.pregunta);
  assert.equal(validarOdontograma({ listo: true, pregunta: '', cambios }).listo, true);
});

test('Lucía web: la guardia va siempre, con la IA caída y en cualquier paso, y el turno sigue', async () => {
  const antes = globalThis.fetch; let ia = 0; globalThis.fetch = async (u) => { if (String(u).includes('ia.test')) ia += 1; return new Response('{}', { status: 500 }); };
  const pedir = async (body, x = {}) => { let s, j; const res = { setHeader() {}, status(c) { s = c; return this; }, json(o) { j = o; return this; } }; await asistente({ method: 'POST', headers: { host: 'h', 'x-forwarded-for': '1.1.1.1' }, body, ...x }, res); return { s, ...j }; };
  try {
    for (const paso of ['', 'dni', 'tel', 'nombre', 'apellido', 'datosOk', 'previa', 'motivo', 'opciones']) {
      const estado = paso ? cerrarEstado({ v: 1, paso, motivo: 'conducto', prefs: {}, vistas: [], revisar: [], opciones: [] }) : '';
      const r = await pedir({ messages: [{ role: 'user', content: 'me cuesta respirar' }], estado });
      assert.equal(r.s, 200); assert.match(r.reply, /guardia médica.*\[\[URGENCIAS\]\]/, paso); if (paso) assert.equal(abrirEstado(r.estado).paso, paso);
    }
    assert.equal(ia, 0);
    for (let i = 0; i < 25; i += 1) assert.equal((await pedir({ messages: [{ role: 'user', content: 'no puedo respirar' }] })).s, 200);
    assert.equal((await pedir({}, { method: 'GET' })).s, 401); assert.equal(ia, 0);
    assert.equal((await pedir({}, { method: 'GET', headers: { 'x-prueba-key': 'ak' } })).s, 200); assert.equal(ia, 1);
  } finally { globalThis.fetch = antes; }
});
