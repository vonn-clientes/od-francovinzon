import test from 'node:test'; import assert from 'node:assert/strict'; import { esPrimeraVisita } from '../lib/cuentas.js';
test('la tarjeta de primera vez sale solo con el primer turno de un paciente nuevo', () => {
  const t = [{ nuevo: true }], si = (x) => esPrimeraVisita({ proximos: t, ...x });
  assert.equal(si({}), true); assert.equal(esPrimeraVisita({ proximos: [] }), false); assert.equal(esPrimeraVisita({ proximos: [{ nuevo: false }] }), false);
  assert.equal(si({ anteriores: [{}] }), false); assert.equal(si({ visita: '2026-10-01' }), false); assert.equal(si({ historia: [{}] }), false);
});
