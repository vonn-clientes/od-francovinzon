import test from 'node:test';
import assert from 'node:assert/strict';
Object.assign(process.env, { SUPABASE_URL: 'http://base.test', SUPABASE_SERVICE_KEY: 'x', GESTION_KEY: 'gk', ADMIN_KEY: 'ak', SUPABASE_AGENDA_PRIMARY: '1' });
const { bocaDePaciente, proximoControl } = await import('../lib/bocaPaciente.js');
const { resumenPaciente, ultimaVisita } = await import('../lib/resumenPaciente.js');
const { verComo } = await import('../lib/cuentas.js');
const { conModoPrueba } = await import('../lib/turnosOnline.js');
const HOY = '2026-12-30', mov = (fecha, tratamiento, x = {}) => ({ fecha, tratamiento, debe: '99', haber: '0', ...x });
const ver = (movs, x = {}) => { const f = { movimientos: movs }, b = bocaDePaciente(f, { hoy: HOY }), control = proximoControl(b.historia, b.estado.orto, { hoy: HOY, tieneTurno: !!x.proximo, enCurso: b.enCurso, abierto: b.abierto }); return resumenPaciente(b, { control, hoy: HOY, visita: ultimaVisita(f, HOY), ...x }); };

test('resumen: los ocho casos, sin piezas ni nombres de trabajos', () => {
  const casos = [
    [[mov('01/06/2026', 'Armado de ortodoncia superior e inferior'), mov('10/12/2026', 'Ajuste de ortodoncia')], {}, /ortodoncia sigue en marcha/, 'Te toca un ajuste desde el 7 de enero.', /brackets/],
    [[mov('26/12/2026', 'Apertura de conducto en 26')], {}, /tratamiento por terminar/, 'Te toca volver desde el 10 de enero. Es importante completarlo, aunque no moleste.', /se sale/],
    [[mov('18/11/2026', 'Limpieza')], {}, /cuidando tu sonrisa/, 'Te toca un control desde el 19 de mayo.', /Para que dure/],
    [[mov('20/12/2026', 'Restauracion en 26')], {}, /cuidando tu sonrisa/, 'Te toca un control desde el 20 de junio.', /al morder/],
    [[mov('27/12/2026', 'Extraccion de 36')], {}, /estos días/, 'La próxima visita la indica Franco. Si no tenés claro cuándo es, escribinos.', /indicaciones que te dio/],
    [[mov('15/12/2026', 'Consulta')], {}, /cuidando tu sonrisa/, 'Te toca un control desde el 15 de junio.', /Cepillado/],
    [[], {}, /cuándo te toca volver/, 'Después de la próxima visita lo vas a encontrar en este lugar.', /Cepillado/],
    [[mov('18/11/2026', 'Limpieza')], { titular: false }, /cuidando su sonrisa/, 'Le toca un control desde el 19 de mayo.', /Para que dure/],
  ];
  for (const [m, x, titulo, texto, consejo] of casos) { const r = ver(m, x); assert.match(r.titulo, titulo); assert.equal(r.texto, texto); assert.match(r.consejo, consejo); assert.ok(!/extracc|implant|conducto|caries|corona|\b[1-8]6\b/i.test(JSON.stringify(r)), JSON.stringify(r)); }
  assert.equal(ver([mov('26/12/2026', 'Apertura de conducto en 26')], { proximo: '2027-01-12' }).texto, 'Es importante completarlo, aunque no moleste.'); // el turno ya se ve arriba
  assert.equal(ver([mov('18/11/2026', 'Limpieza')], { proximo: '2027-01-12' }).texto, '');
});
test('resumen: después de una cirugía la fecha la da Franco, salvo que la haya anotado', () => {
  assert.equal(ver([mov('27/12/2026', 'Implante en 36')]).sinFecha, true); assert.equal(ver([mov('20/11/2026', 'Implante en 36')]).sinFecha, true);
  for (const m of ['Consulta', 'zzz']) { const r = ver([mov('22/12/2026', 'Extraccion de 36'), mov('28/12/2026', m)]); assert.equal(r.sinFecha, true, m); assert.match(r.consejo, /sangrado/, m); }
  assert.match(ver([mov('27/12/2026', 'Extraccion de 36')], { anteriores: [{ fecha: '2026-12-29' }] }).consejo, /sangrado/); // vino después y no se anotó
  const r = ver([mov('27/12/2026', 'Extraccion de 36', { proximoTurno: 'en 10 días' })]); assert.equal(r.sinFecha, undefined); assert.equal(r.texto, 'Te toca volver desde el 6 de enero.');
});
test('resumen: una ortodoncia dejada no sigue en marcha, y una visita que no se entiende igual cuenta', () => {
  const o = ver([mov('01/06/2024', 'Armado de ortodoncia superior e inferior'), mov('10/12/2024', 'Ajuste de ortodoncia')]); assert.equal(o.titulo, 'Hace tiempo que no nos vemos'); assert.equal(o.texto, 'Ya es momento de un control.');
  const m = [mov('10/11/2026', 'Extraccion de 36'), mov('28/12/2026', 'zzz 25 mo'), mov('29/12/2026', 'Pago')]; assert.equal(ultimaVisita({ movimientos: m }, HOY), '2026-12-28'); assert.match(ver(m).consejo, /^Cepillado/);
  assert.equal(ultimaVisita({ movimientos: [mov('10/02/2027', 'Consulta')] }, HOY), '');
});
test('la API de la cuenta no manda piezas, historia ni motivos de turnos pasados', async () => {
  const f = (d) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC' }).format(new Date(Date.now() - d * 864e5)), antes = globalThis.fetch;
  const ini = new Date(Date.now() - 5 * 864e5).toISOString(), turno = { id: 't1', inicio: ini, fin: ini, dni: '30111222', telefono: '3442111222', paciente_nombre: 'Ana Paz', motivo: 'Conducto' };
  const R = { consultorio_leer_ficha: { ficha: { campos: { nombre: 'Ana', apellido: 'Paz', dni: '30.111.222', telefono: '3442111222' }, movimientos: [mov(f(3), 'Extraccion de 36'), mov(f(60), 'Conducto en 14')] } }, consultorio_agenda_buscar_por_dni: [turno], consultorio_agenda_listar: { turnos: [], bloqueos: [] }, consultorio_vinculos_buscar: {}, consultorio_config_leer_varias: {} };
  globalThis.fetch = async (u) => { const n = String(u).split('/rpc/')[1]; return new Response(JSON.stringify(R[n] ?? null), { status: n ? 200 : 500 }); };
  try {
    const r = await conModoPrueba(() => verComo('F1', { accion: 'persona' }))({ headers: { 'x-prueba-key': 'ak' }, query: {}, body: {} }); assert.equal(r.ok, true); assert.equal(r.resumen.titulo, 'A cuidarse estos días');
    assert.equal(r.boca, null); assert.equal(r.control, null); assert.equal(r.sugerido, null); assert.equal(r.anteriores.length, 1);
    assert.ok(!/extracc|conducto|motivo|pieza|historia|ortodoncia/i.test(JSON.stringify(r)), JSON.stringify(r));
  } finally { globalThis.fetch = antes; }
});
