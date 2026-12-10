import test from 'node:test';
import assert from 'node:assert';
import { contarVigentes } from './resumen.js';
test('no cuenta cancelados', () => {
  assert.equal(contarVigentes([{ estado: 'confirmado' }, { estado: 'cancelado' }, { status: 'cancelled' }, {}]), 2);
});
