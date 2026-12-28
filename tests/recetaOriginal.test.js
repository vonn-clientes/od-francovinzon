import test from 'node:test';
import assert from 'node:assert/strict';
import handler, { dniDesdeTextoReceta } from '../api/gestion/pacientes.js';

test('dniDesdeTextoReceta lee el DNI en los formatos comunes', () => {
  assert.equal(dniDesdeTextoReceta('Paciente: Ana Prueba\nDNI: 11.222.333'), '11222333');
  assert.equal(dniDesdeTextoReceta('D.N.I. 7.123.456'), '7123456');
  assert.equal(dniDesdeTextoReceta('Documento N° 30111222'), '30111222');
  assert.equal(dniDesdeTextoReceta('Matrícula 12345 — sin documento'), '');
});

test('receta-subir-original exige la clave', async () => {
  process.env.GESTION_KEY = 'clave-real';
  let status = 0, body = null;
  const res = { setHeader() {}, status(c) { status = c; return this; }, json(b) { body = b; return this; } };
  await handler({ method: 'POST', headers: {}, query: {}, body: { accion: 'receta-subir-original', pdfBase64: 'JVBERi0=' } }, res);
  assert.equal(status, 401);
  assert.equal(body.success, false);
});
