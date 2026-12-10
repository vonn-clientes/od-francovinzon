import test from 'node:test';
import assert from 'node:assert/strict';
import { agregarEspera } from './espera.js';

test('misma persona no se agrega dos veces y se devuelve un array', () => {
  const l = agregarEspera([], { documento: '111', tipoDocumento: 'dni', nombre: 'Ana Prueba' });
  const r = agregarEspera(l, { documento: '111', tipoDocumento: 'dni', motivo: 'control' });
  assert.ok(Array.isArray(r));
  assert.equal(r.length, 1);
  assert.notEqual(r, l);
  assert.equal(r.agregado, false);
  assert.equal(r.descartado.motivo, 'control');
  assert.equal(l.agregado, true);
});
test('detecta por id, dni/documento sin tipo, e id contra documento', () => {
  assert.equal(agregarEspera([{ id: 1 }], { id: 1 }).length, 1);
  assert.equal(agregarEspera([{ dni: '5' }], { documento: 5 }).length, 1);
  assert.equal(agregarEspera([{ id: 1, documento: '7' }], { documento: '7' }).length, 1);
  assert.equal(agregarEspera([{ documento: '7' }], { id: 1, documento: '7' }).length, 1);
});
test('personas distintas se agregan', () => {
  assert.equal(agregarEspera([{ id: 1 }], { id: 2 }).length, 2);
  assert.equal(agregarEspera([{ nombre: 'A' }], { nombre: 'B' }).length, 2);
  assert.equal(agregarEspera([{ documento: '111', tipoDocumento: 'dni' }], { documento: '111', tipoDocumento: 'pasaporte' }).length, 2);
});
test('ids distintos con mismo documento son personas distintas', () => {
  const r = agregarEspera([{ id: 1, documento: '9' }], { id: 2, documento: '9' });
  assert.equal(r.length, 2);
  assert.equal(r.agregado, true);
});
