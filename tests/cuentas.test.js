import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'http://base.test'; process.env.SUPABASE_SERVICE_KEY = 'x'; process.env.GESTION_KEY = 'clave-de-prueba';
const { hashClave, claveCorrecta, claveValida, cuentaDeSesion, personaDe, manejarCuenta, usuarioInstagram } = await import('../lib/cuentas.js');
const { cerrarEstado } = await import('../lib/turnosOnline.js');
const { revisarLectura, imagenValida } = await import('../lib/lectorDni.js');
const { bocaDePaciente, proximoControl } = await import('../lib/bocaPaciente.js');

const CUENTA = { id: 'c1', dni: '30111222', nombre: 'Juana', apellido: 'Perez', email: 'j@x.com', telefono: '5493442111222', sesion_version: 2, personas: [{ id: 'p1', dni: '55123456', nombre: 'Tomas', apellido: 'Perez' }] };
const conBase = async (cuenta, f) => { const antes = globalThis.fetch; globalThis.fetch = async () => new Response(JSON.stringify(cuenta)); try { return await f(); } finally { globalThis.fetch = antes; } };
const pedido = (s) => ({ headers: { cookie: `otra=1; __Host-cuenta=${cerrarEstado(s)}` } });

test('contraseñas: se guardan con sal y solo entra la correcta', async () => {
  const a = await hashClave('luna-verde-7'), b = await hashClave('luna-verde-7');
  assert.notEqual(a, b); assert.ok(!a.includes('luna'));
  assert.equal(await claveCorrecta('luna-verde-7', a), true); assert.equal(await claveCorrecta('luna-verde-8', a), false);
  assert.equal(await claveCorrecta('x', undefined), false); assert.equal(await claveCorrecta('x', '-'), false);
  assert.ok(claveValida('corta')); assert.ok(claveValida('12345678')); assert.equal(claveValida('luna-verde-7'), '');
});
test('sesión: vale solo con la versión actual y el tipo correcto', async () => {
  await conBase(CUENTA, async () => {
    assert.equal((await cuentaDeSesion(pedido({ t: 'sesion', id: 'c1', v: 2 })))?.id, 'c1');
    assert.equal(await cuentaDeSesion(pedido({ t: 'sesion', id: 'c1', v: 1 })), null);
    assert.equal(await cuentaDeSesion(pedido({ t: 'crear', id: 'c1', v: 2 })), null);
    assert.equal(await cuentaDeSesion({ headers: { cookie: '__Host-cuenta=inventada' } }), null);
  });
});
test('personas: solo la titular y las que agregó', () => {
  assert.equal(personaDe(CUENTA).dni, '30111222'); assert.equal(personaDe(CUENTA, 'p1').dni, '55123456'); assert.equal(personaDe(CUENTA, 'p2'), null);
});
test('un pedido desde otra web se rechaza', async () => {
  let c; const res = { setHeader() {}, status(x) { c = x; return this; }, json() { return this; } };
  const antes = process.env.TURNOS_ONLINE;
  await conBase({ reservaOnlinePausada: false }, () => manejarCuenta({ method: 'POST', headers: { origin: 'https://otra.com', host: 'a.com' }, query: {}, body: { accion: 'yo' } }, res));
  if (antes === undefined) delete process.env.TURNOS_ONLINE;
  assert.equal(c, 403);
});
test('DNI: exige documento real, legible y con fecha posible', () => {
  const ok = { es_dni_argentino: true, es_foto_de_documento: true, legible: true, dni: '30.111.222', nombre: 'JUANA', apellido: 'PEREZ', nacimiento: '1983-05-02' };
  assert.deepEqual(revisarLectura(ok), { ok: true, dni: '30111222', nombre: 'Juana', apellido: 'Perez', nacimiento: '1983-05-02' });
  assert.equal(revisarLectura({ ...ok, es_foto_de_documento: false }).motivo, 'no_es_dni');
  assert.equal(revisarLectura({ ...ok, nacimiento: '1983-02-31' }).motivo, 'borrosa'); assert.equal(revisarLectura({ ...ok, legible: false }).motivo, 'borrosa');
  assert.equal(imagenValida('<svg>'), false);
});
test('mi boca: sin plata, sin diagnósticos y sin pendientes salvo permiso', () => {
  const f = { movimientos: [{ fecha: '20/03/2026', tratamiento: 'Conducto 36', debe: '98765' }, { fecha: '12/08/2026', tratamiento: 'Caries en 14', debe: '' }] };
  const t = JSON.stringify(bocaDePaciente(f)); assert.ok(!t.includes('98765')); assert.ok(!/caries/i.test(t)); assert.match(t, /Tratamiento de conducto/);
  assert.match(JSON.stringify(bocaDePaciente(f, { pendiente: true })), /caries/);
});
test('control: ajuste a las 4 semanas con ortodoncia, 6 meses sin ella', () => {
  const h = [{ fecha: '2026-11-01', trabajos: [{ nombre: 'Ajuste de ortodoncia', piezas: [] }] }];
  assert.deepEqual(proximoControl(h, { sup: true }, { hoy: '2026-12-27', tieneTurno: false }), { motivo: 'ajuste', texto: 'ajuste de ortodoncia', desde: '2026-11-29', vencido: true });
  assert.equal(proximoControl(h, {}, { hoy: '2026-12-27', tieneTurno: false }).vencido, false); assert.equal(proximoControl(h, {}, { hoy: '2026-12-27', tieneTurno: true }), null);
});

test('ortodoncia: cuenta los ajustes desde la última colocación y desaparece si se retiró', () => {
  const m = [['01/02/2024', 'Armado de ortodoncia superior e inferior'], ['10/03/2024', 'Ajuste de ortodoncia'], ['12/04/2024', 'Ajuste de ortodoncia']].map(([fecha, tratamiento]) => ({ fecha, tratamiento, debe: '1' }));
  assert.deepEqual(bocaDePaciente({ movimientos: m }).ortodoncia, { desde: '2024-02-01', ajustes: 2, ultimo: '2024-04-12' });
  assert.equal(bocaDePaciente({ movimientos: [{ fecha: '20/03/2026', tratamiento: 'Limpieza' }] }).ortodoncia, null);
});
test('el celular de un turno web con la identidad en duda no prueba quién es', async () => {
  const { celularConfiable } = await import('../lib/turnosOnline.js');
  for (const m of ['Consulta · revisar DNI', 'Consulta · tiene otro celular', 'Arreglo · verificar identidad', 'Consulta · escribió mal el DNI · dice que ya tuvo la consulta']) assert.equal(celularConfiable({ motivo: m }), false, m);
  for (const m of ['Consulta', 'Ajuste de ortodoncia · dice que ya tuvo la consulta', '', null]) assert.equal(celularConfiable({ motivo: m }), true, String(m));
});
test('QR del consultorio: vence en una hora y no lo reemplaza ningún otro link', async () => {
  const { tokenQr } = await import('../lib/cuentas.js'), { firmarToken, secretoAutoficha } = await import('../lib/autoficha.js');
  const usar = async (qr, accion = 'qr-crear') => { let r; await manejarCuenta({ method: 'POST', query: {}, headers: {}, body: { accion, qr, email: 'a@b.com', clave: 'luna-verde-7' } }, { setHeader() {}, status() { return this; }, json(o) { r = o; } }); return r; };
  await conBase(true, async () => {
    const malos = [undefined, '', 'inventado', tokenQr('sb-1', Date.now() - 3601e3), firmarToken({ fichaId: 'sb-1', secreto: secretoAutoficha('clave-de-prueba') }), cerrarEstado({ t: 'crear', f: 'sb-1' }), cerrarEstado({ t: 'sesion', id: 'c1', v: 2 })];
    for (const t of malos) for (const a of ['qr', 'qr-crear']) assert.equal((await usar(t, a)).vencido, true, `${a} ${t}`);
  });
});

test('usuario de Instagram: acepta @, link o mayúsculas, y rechaza lo que no es un usuario', () => {
  for (const [v, r] of [['@Juana.Perez_1', 'juana.perez_1'], ['https://www.instagram.com/juana_p/?hl=es', 'juana_p'], ['  juana ', 'juana'], ['', ''], ['juana perez', null], ['juana@x.com', null], ['.juana', null], ['a'.repeat(31), null], ['<b>', null]]) assert.equal(usuarioInstagram(v), r, v);
});
