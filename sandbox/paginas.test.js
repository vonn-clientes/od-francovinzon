import test from 'node:test';
import assert from 'node:assert';
import { pagina } from './paginas.js';
test('la página 2 no repite el último de la página 1', () => {
  const l = ['a', 'b', 'c', 'd', 'e'];
  assert.deepEqual(pagina(l, 1, 2), ['a', 'b']);
  assert.deepEqual(pagina(l, 2, 2), ['c', 'd']);
  assert.deepEqual(pagina(l, 3, 2), ['e']);
});
