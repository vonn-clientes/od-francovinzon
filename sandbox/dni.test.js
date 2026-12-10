import test from 'node:test';
import assert from 'node:assert';
import { dniValido } from './dni.js';
test('dni solo dígitos', () => {
  assert.equal(dniValido('1234567'), true);
  assert.equal(dniValido('12.345.678'), true);
  assert.equal(dniValido(' 12345678 '), true);
  assert.equal(dniValido('abcdefgh'), false);
  assert.equal(dniValido('12a45678'), false);
  assert.equal(dniValido('AB-1234567'), false);
  assert.equal(dniValido('123'), false);
});
