import test from 'node:test';
import assert from 'node:assert';
import { PRECIO_CONSULTA } from './precios.js';
test('la consulta cuesta 18000', () => {
  assert.strictEqual(PRECIO_CONSULTA, 18000);
});
