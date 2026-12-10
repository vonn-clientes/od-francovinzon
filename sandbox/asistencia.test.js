import test from 'node:test';
import assert from 'node:assert/strict';
import { asistencia } from './asistencia.js';
test('sin turnos da null (sin datos)', () => { assert.equal(asistencia(0, 0), null); });
test('0 de 5 es 0%', () => { assert.equal(asistencia(0, 5), 0); });
test('vino > total es inconsistente: null', () => {
  const w = console.warn; let n = 0; console.warn = () => n++;
  assert.equal(asistencia(12, 10), null);
  console.warn = w; assert.equal(n, 1);
});
test('normal', () => { assert.equal(asistencia(3, 4), 75); });
