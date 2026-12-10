import test from 'node:test';
import assert from 'node:assert/strict';
import { buscar } from './buscador.js';
import { buscarObraSocial } from './obrassociales.js';
test('pacientes: ignora tildes y mayúsculas', () => {
  const l = [{ nombre: 'Pérez' }, { nombre: 'Gómez' }];
  assert.equal(buscar(l, 'perez').length, 1);
  assert.equal(buscar(l, 'PEREZ').length, 1);
  assert.equal(buscar(l, 'pérez').length, 1);
});
test('obras sociales: ignora tildes y mayúsculas', () => {
  const l = ['Obra Médica', 'OSDE'];
  assert.deepEqual(buscarObraSocial(l, 'MEDICA'), ['Obra Médica']);
  assert.deepEqual(buscarObraSocial(l, 'osde'), ['OSDE']);
});
