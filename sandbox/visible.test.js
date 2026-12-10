import test from 'node:test';
import assert from 'node:assert/strict';
test('los módulos cargan', async () => {
  await import('./cobros.js');
  await import('./sena.js');
});
test('conservan los centavos', async () => {
  const { formatearMonto } = await import('./cobros.js');
  const { formatearSena } = await import('./sena.js');
  assert.equal(formatearMonto(1500.5), '$1500,50');
  assert.equal(formatearSena(1500.5), '$1500,50');
  assert.equal(formatearMonto(900), '$900,00');
});
