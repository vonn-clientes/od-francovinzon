import test from 'node:test';
import assert from 'node:assert/strict';
import { aplicarAccion, trabajosVigentes } from '../lib/fichaMotor.js';
import { contarPreguntas, interpretarVisita, piezaValida, sinIdentidad, tieneObraSocial, validar } from '../lib/interpreteVisita.js';

const completa = { listo: true, pregunta: '', motivo: 'Restauración estética en pieza 36', trabajos: [{ tipo: 'restauracion', piezas: [36], caras: ['oclusal'], detalle: '' }], costo: 80000, monedaCosto: 'ARS', pagoRespondido: true, pagos: [{ monto: 50000, moneda: 'ARS', forma: 'Efectivo' }], proximoTurno: '' };
const responde = (obj, extra = {}) => ({ ok: true, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(obj) }], ...extra }) });

test('piezas FDI: adultos y de leche', () => {
  for (const n of [11, 18, 48, 55, 85]) assert.equal(piezaValida(n), true);
  for (const n of [10, 19, 49, 56, 91, 160, 0]) assert.equal(piezaValida(n), false);
});
test('el nombre y el DNI del paciente no salen del sistema', () => {
  const t = sinIdentidad('A Juana Pérez DNI 11.222.333 le hice rest en 36, 80000', { nombre: 'Juana', apellido: 'Pérez', dni: '11222333' });
  assert.doesNotMatch(t, /juana|pérez|222/i);
  assert.match(t, /rest en 36, 80000/);
});
test('tapa el nombre sin importar tildes y no rompe palabras del oficio', () => {
  const p = { nombre: 'Fausto', apellido: 'Corona', dni: '11222333' };
  assert.equal(sinIdentidad('corona en 36, tr fausto 40', p), 'corona en 36, tr fausto 40');
  assert.doesNotMatch(sinIdentidad('Fausto Corona rest en 36', p), /fausto|corona/i);
  assert.doesNotMatch(sinIdentidad('PEREZ dni 11-222-333', { apellido: 'Pérez', dni: '11222333' }), /perez|222/i);
  assert.equal(sinIdentidad('tel 3442 123456 o 1112223334', p), 'tel [teléfono] o [teléfono]');
  assert.equal(sinIdentidad('80000 y 1.770.000', p), '80000 y 1.770.000');
});
test('una visita completa queda lista', () => {
  const { pagoRespondido, ...esperada } = completa;
  assert.deepEqual(validar(completa), esperada);
});
test('si falta un dato o el modelo duda, se vuelve a preguntar', () => {
  assert.match(validar({ ...completa, costo: null }).pregunta, /Cuánto/);
  assert.match(validar({ ...completa, pagos: [], pagoRespondido: false }).pregunta, /Pagó/);
  // La forma de pago no se pregunta: se toca en el resumen.
  assert.equal(validar({ ...completa, pagos: [{ monto: 5, moneda: 'ARS', forma: 'Sin dato' }], pregunta: '¿Cómo pagó?' }).listo, true);
  assert.equal(validar({ ...completa, pregunta: '¿En qué cara?' }).listo, true);
  assert.match(validar({ ...completa, trabajos: [{ ...completa.trabajos[0], piezas: [59] }] }).pregunta, /59 no existe/);
  assert.equal(validar({ ...completa, pregunta: '¿36 o 46?' }).listo, false);
  assert.equal(validar({ ...completa, pagos: [] }).listo, true);
  assert.equal(validar({ ...completa, costo: 0, pagos: [] }).listo, true);
  assert.equal(validar({ ...completa, costo: -5 }).listo, false);
});
test('llama a la API sin datos del paciente y reintenta si falla', async () => {
  const cuerpos = []; let n = 0;
  const r = await interpretarVisita({
    mensajes: [{ rol: 'usuario', texto: 'Juana rest est en 36' }, { rol: 'asistente', texto: '¿Cuánto sale?' }, { rol: 'usuario', texto: '80 mil, dejó 50 ef' }],
    pausa: 0, paciente: { nombre: 'Juana' }, env: { ANTHROPIC_API_KEY: 'k' },
    fetchImpl: async (u, i) => { cuerpos.push(JSON.parse(i.body)); n += 1; return n === 1 ? { ok: false, status: 529 } : responde(completa); },
  });
  assert.equal(r.visita.listo, true);
  assert.equal(cuerpos.length, 2);
  assert.doesNotMatch(JSON.stringify(cuerpos), /Juana/);
  assert.deepEqual(cuerpos[0].messages.map((m) => m.role), ['user', 'assistant', 'user']);
});
test('sin clave, clave rechazada o respuesta cortada: avisa sin romper', async () => {
  const mensajes = [{ rol: 'usuario', texto: 'x' }];
  assert.equal((await interpretarVisita({ mensajes, env: {} })).motivo, 'sin_clave');
  let n = 0;
  assert.equal((await interpretarVisita({ mensajes, env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async () => { n += 1; return { ok: false, status: 401 }; } })).motivo, 'http_401');
  assert.equal(n, 1);
  assert.equal((await interpretarVisita({ mensajes, pausa: 0, env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async () => responde({}, { stop_reason: 'max_tokens' }) })).motivo, 'incompleto');
});
const ahora = '2026-12-21T13:00:00Z';
const vacia = () => ({ id: 'f', campos: {}, financiero: {}, movimientos: [], prestacionesObraSocial: [] });
const visita = (x = {}) => ({ visitaId: 'a'.repeat(32), fecha: '21/12/2026', trabajos: [{ tipo: 'restauracion', piezas: [36, 99], caras: ['oclusal'], detalle: '' }], proximoTurno: 'Limpieza', movimientos: [{ tratamiento: 'Restauración estética en pieza 36', debe: 80000, haber: 50000, formaPago: 'Efectivo' }], ...x });
const guardar = (f, b) => aplicarAccion(f, 'visita-guardar', b, { ahora }).ficha;
test('guardar una visita: texto, trabajos, saldo, y reintentar no duplica', () => {
  const f = guardar(guardar(vacia(), visita()), visita());
  assert.equal(f.movimientos.length, 1);
  assert.equal(f.movimientos[0].tratamiento, 'Restauración estética en pieza 36');
  assert.deepEqual(trabajosVigentes(f.movimientos[0])[0].piezas, [36]);
  assert.equal(f.financiero.saldo, '$30.000,00');
});
test('dos formas de pago son dos movimientos; corregir después de un guardado dudoso reemplaza', () => {
  const dos = guardar(vacia(), visita({ movimientos: [{ tratamiento: 'Conducto en 26', debe: 80000, haber: 50000, formaPago: 'Efectivo' }, { tratamiento: 'Entrega de dinero', debe: 0, haber: 30000, formaPago: 'Transferencia (Aye)' }] }));
  assert.equal(dos.movimientos.length, 2);
  assert.notEqual(dos.movimientos[0].fila, dos.movimientos[1].fila);
  assert.equal(dos.financiero.saldo, '$0,00');
  const corregida = guardar(dos, visita({ movimientos: [{ tratamiento: 'Conducto en 27', debe: 100000, haber: 0 }] }));
  assert.equal(corregida.movimientos.length, 1);
  assert.equal(corregida.movimientos[0].id, dos.movimientos[0].id);
  assert.equal(corregida.financiero.saldo, '$100.000,00');
});
test('si la visita se anuló, reintentar avisa en vez de decir que guardó', () => {
  const f = guardar(vacia(), visita());
  const anulada = aplicarAccion(f, 'movimiento-anular', { idRegistro: f.movimientos[0].id }, { ahora }).ficha;
  assert.throws(() => guardar(anulada, visita()), /anuló/);
  assert.deepEqual(trabajosVigentes(anulada.movimientos[0]), []);
});
test('editar solo la plata conserva los trabajos; cambiar el motivo a mano los descarta', () => {
  const m = guardar(vacia(), visita()).movimientos[0], editar = (tratamiento) => aplicarAccion({ ...vacia(), movimientos: [m] }, 'movimiento-editar', { idRegistro: m.id, fecha: m.fecha, tratamiento, debe: 1, haber: 0 }, { ahora }).ficha.movimientos[0];
  assert.equal(editar(m.tratamiento).tratamiento, m.tratamiento);
  assert.equal(trabajosVigentes(editar(m.tratamiento)).length, 1);
  assert.equal(trabajosVigentes(editar('Extracción de 46')).length, 0);
});

test('particular no es obra social, aunque esté mal escrito', () => {
  for (const x of ['', 'Particular', 'particuar', 'PARTIULAR', 'Sin obra social', 'No tiene', '-']) assert.equal(tieneObraSocial(x), false, x);
  for (const x of ['OSPE', 'Sancor Salud (Iva Gravado)', 'PAMI', 'Sanos', 'Sancor', 'Swiss Medical', 'Farmacia']) assert.equal(tieneObraSocial(x), true, x);
});
test('con obra social no se exige el costo: una pregunta con botones', () => {
  const falta = { ...completa, listo: false, costo: null, pagos: [], pagoRespondido: false, plata: 'sin_decir' }, os = { conObraSocial: true };
  for (const pregunta of ['', '¿Cuánto sale lo de hoy?']) {
    const r = validar({ ...falta, pregunta }, os);
    assert.match(r.pregunta, /lo cubre la obra social/); assert.equal(r.sobrePlata, true);
  }
  assert.equal(validar({ ...falta, pregunta: '¿Qué pieza era?' }, os).pregunta, '¿Qué pieza era?');
  assert.equal(validar({ ...falta, pregunta: '¿Qué pieza era?' }, os).sobrePlata, undefined);
  const c = validar({ ...falta, plata: 'cubre_obra_social' }, os);
  assert.equal(c.listo, true); assert.equal(c.costo, 0); assert.equal(c.cobertura, 'obra_social');
  const pago = validar({ ...falta, plata: 'dicha', pagoRespondido: true, pagos: [{ monto: 20000, moneda: 'ARS', forma: 'Efectivo' }] }, os);
  assert.equal(pago.listo, true); assert.equal(pago.costo, 20000); assert.equal(pago.cobertura, undefined);
});
test('si no sabe el valor queda para completar, también sin obra social', () => {
  const r = validar({ ...completa, costo: null, pagos: [], pagoRespondido: false, plata: 'no_sabe', pregunta: '¿Cuánto sale?' });
  assert.equal(r.listo, true); assert.equal(r.cobertura, 'a_completar');
  assert.match(validar({ ...completa, costo: null, pagos: [], pagoRespondido: false }).pregunta, /Cuánto/);
});
test('a la IA le llega que tiene obra social, nunca cuál', async () => {
  let cuerpo = '';
  await interpretarVisita({ mensajes: [{ rol: 'usuario', texto: 'rest en 36' }], pausa: 0, paciente: { obraSocial: 'Sancor Salud' }, env: { ANTHROPIC_API_KEY: 'k' }, fetchImpl: async (u, i) => { cuerpo = i.body; return responde(completa); } });
  assert.match(cuerpo, /\[con obra social\] rest en 36/); assert.doesNotMatch(cuerpo, /sancor/i);
});
test('la cobertura se guarda y se va cuando se carga el valor', () => {
  let f = guardar(vacia(), visita({ movimientos: [{ tratamiento: 'Restauración en 36', debe: 0, haber: 0, cobertura: 'a_completar' }] }));
  const m = f.movimientos[0]; assert.equal(m.cobertura, 'a_completar');
  const editar = (x) => aplicarAccion(f, 'movimiento-editar', { idRegistro: m.id, fecha: m.fecha, tratamiento: m.tratamiento, debe: 0, haber: 0, ...x }, { ahora }).ficha.movimientos[0].cobertura;
  assert.equal(editar({}), 'a_completar'); assert.equal(editar({ cobertura: 'obra_social' }), 'obra_social');
  assert.equal(editar({ debe: 30000 }), undefined); assert.equal(editar({ cobertura: 'x' }), 'a_completar');
});

const pago = (monto) => [{ monto, moneda: 'ARS', forma: 'Transferencia' }];
test('solo vino a pagar: nunca pregunta cuánto salió', () => {
  const r = validar({ ...completa, motivo: '', trabajos: [], costo: null, pagos: pago(110000), pregunta: '¿Cuánto sale lo de hoy?' });
  assert.equal(r.listo, true); assert.equal(r.costo, 0); assert.equal(r.motivo, 'Entrega de dinero'); assert.equal(r.saldoAnterior, undefined);
});
test('deuda de la ficha de papel: se entiende sola y no es un trabajo de hoy', () => {
  const base = { ...completa, motivo: 'Entrega', trabajos: [], saldoAnterior: true, deudaAnterior: null };
  const r = validar({ ...base, costo: null, pagos: pago(110000), pregunta: '¿Qué trabajo era?', listo: false });
  assert.equal(r.listo, true); assert.equal(r.saldoAnterior, true); assert.equal(r.costo, 0); assert.equal(r.motivo, 'Pago de saldo anterior');
  // Si el modelo puso lo de antes como costo, no se cobra dos veces.
  const mal = validar({ ...base, costo: 110000, pagos: pago(110000) });
  assert.equal(mal.costo, 0); assert.equal(mal.deudaAnterior, 110000); assert.equal(mal.listo, true);
  const parte = validar({ ...base, costo: 0, deudaAnterior: 200000, pagos: pago(110000) });
  assert.equal(parte.deudaAnterior, 200000); assert.equal(parte.listo, true);
  assert.equal(validar({ ...base, costo: 0, pagos: [] }).pregunta, '¿Cuánto pagó?');
});
test('después de dos preguntas no insiste: la plata la completa la secretaria', () => {
  const falta = { ...completa, costo: null, pagos: [], pagoRespondido: false, plata: 'sin_decir', pregunta: '¿Y cuánto?' };
  assert.equal(validar(falta, { preguntas: 1 }).listo, false);
  const r = validar(falta, { preguntas: 2 });
  assert.equal(r.listo, true); assert.equal(r.cobertura, 'a_completar');
  assert.equal(contarPreguntas([{ rol: 'asistente', texto: '¿Qué pieza?' }, { rol: 'asistente', texto: 'Quedó así: x' }, { rol: 'asistente', texto: '¿Cuánto?' }]), 1);
});
test('el saldo anterior suma a la deuda y queda marcado; cambiarle el motivo le saca la marca', () => {
  const f = guardar(vacia(), visita({ trabajos: [], movimientos: [{ tratamiento: 'Pago de saldo anterior', debe: 110000, haber: 110000, formaPago: 'Transferencia', saldoAnterior: true }] }));
  const m = f.movimientos[0];
  assert.equal(f.financiero.saldo, '$0,00'); assert.equal(m.saldoAnterior, true);
  const editar = (tratamiento) => aplicarAccion(f, 'movimiento-editar', { idRegistro: m.id, fecha: m.fecha, tratamiento, debe: 110000, haber: 110000 }, { ahora }).ficha.movimientos[0].saldoAnterior;
  assert.equal(editar(m.tratamiento), true); assert.equal(editar('Restauración en 36'), undefined);
});

test('las piezas y el precio no se confunden con un teléfono', () => {
  assert.equal(sinIdentidad('rest 26 27 36 37 120000 pago todo', {}), 'rest 26 27 36 37 120000 pago todo');
  for (const t of ['3442 123456', '11 2345 6789', '54 9 3442 67 00 70', '3442-15-123456', '+54 11 2345 6789']) assert.equal(sinIdentidad(t, {}), '[teléfono]', t);
});
test('la deuda de antes lleva su moneda', () => {
  const r = validar({ ...completa, trabajos: [], costo: 0, saldoAnterior: true, deudaAnterior: 200, monedaDeudaAnterior: 'USD', pagos: pago(100000) });
  assert.equal(r.monedaDeudaAnterior, 'USD'); assert.equal(r.deudaAnterior, 200);
});
test('movimiento a mano: reintentar no duplica, sin negativos ni fechas futuras', () => {
  const b = { idNuevo: 'c'.repeat(32), fecha: '21/12/2026', tratamiento: 'Limpieza', debe: 50000, haber: 0 }, agregar = (f, x = {}) => aplicarAccion(f, 'movimiento-agregar', { ...b, ...x }, { ahora }).ficha;
  const f = agregar(agregar(vacia()), { debe: 60000 });
  assert.equal(f.movimientos.length, 1); assert.equal(f.financiero.saldo, '$60.000,00');
  assert.throws(() => agregar(vacia(), { haber: -5000 }), /negativo/);
  assert.throws(() => agregar(vacia(), { fecha: '21/12/2062' }), /futura/);
});
