import test from 'node:test';
import assert from 'node:assert/strict';
test('los módulos cargan', async () => {
  await import('./cobros.js');
  await import('./sena.js');
});
test('los centavos no se pierden', async () => {
  const { formatearMonto } = await import('./cobros.js');
  const { formatearSena } = await import('./sena.js');
  assert.equal(formatearMonto(1500.5), '$1500,50');
  assert.equal(formatearSena(200.25), '$200,25');
  assert.equal(formatearMonto(1500), '$1500');
});
