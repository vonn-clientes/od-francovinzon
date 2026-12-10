import test from 'node:test';
import assert from 'node:assert';
test('los módulos cargan', async () => {
  await import('./espera.js');
});
test('no duplica a la misma persona', async () => {
  const { agregarEspera } = await import('./espera.js');
  const l = agregarEspera([], { id: 7, nombre: 'Ana Prueba' });
  assert.ok(Array.isArray(l));
  const r = agregarEspera(l, { id: 7, nombre: 'Ana Prueba', motivo: 'nuevo' });
  assert.strictEqual(r, l);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(agregarEspera(l, { id: 8, nombre: 'Otra' }).length, 2);
});
test('compara cada identificador por su lado', async () => {
  const { agregarEspera } = await import('./espera.js');
  const l = agregarEspera([], { id: 1, documento: '123', nombre: 'Ana Prueba' });
  assert.strictEqual(agregarEspera(l, { documento: '123', nombre: 'Ana' }).length, 1);
  assert.strictEqual(agregarEspera(l, { documento: '1', nombre: 'Otra' }).length, 2);
  assert.strictEqual(agregarEspera(l, { dni: '1', nombre: 'Otra' }).length, 2);
});
