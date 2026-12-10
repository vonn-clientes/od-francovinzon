import test from 'node:test';
import assert from 'node:assert/strict';
import { agregarEspera as agr } from './espera.js';
const agregarEspera = (l, p) => agr(l, p).lista;
test('no duplica a la misma persona', () => {
  const a = agregarEspera([], { id: 'x1', nombre: 'Ana Prueba' });
  const r = agregarEspera(a, { id: 'x1', nombre: 'Ana Prueba' });
  assert.equal(r.length, 1);
  assert.equal(agregarEspera(r, { id: 'x2', nombre: 'Beto' }).length, 2);
});
test('mismo nombre con distinto id son personas distintas', () => {
  const a = agregarEspera([], { id: 'a', nombre: 'Juan Prueba' });
  assert.equal(agregarEspera(a, { id: 'b', nombre: 'Juan Prueba' }).length, 2);
});
test('sin id ni dni nunca se descarta', () => {
  const a = agregarEspera([], { nombre: 'Juan Prueba' });
  assert.equal(agregarEspera(a, { nombre: 'Juan Prueba' }).length, 2);
});
test('mismo dni con distinto id no se rechaza', () => {
  const a = agregarEspera([], { id: 'a', dni: '11111111' });
  assert.equal(agregarEspera(a, { id: 'b', dni: '11111111' }).length, 2);
});
test('sin id, dni repetido se detecta aunque cambie el formato', () => {
  const a = agregarEspera([], { dni: '11.111.111', nombre: 'Z' });
  assert.equal(agregarEspera(a, { dni: '11111111', nombre: 'Z' }).length, 1);
});
test('pasaportes con letras distintas no chocan', () => {
  const a = agregarEspera([], { dni: 'AB123456' });
  assert.equal(agregarEspera(a, { dni: 'CD123456' }).length, 2);
});
test('dni de relleno no choca', () => {
  let a = agregarEspera([], { dni: '[número]' });
  a = agregarEspera(a, { dni: '[número]' });
  a = agregarEspera(a, { dni: '0' });
  a = agregarEspera(a, { dni: '0' });
  assert.equal(a.length, 4);
});
test('avisa que ya existía', () => {
  const r = agr([{ id: 'x1', nombre: 'Ana' }], { id: 'x1', nombre: 'Ana B' });
  assert.equal(r.agregado, false);
  assert.equal(r.existente.nombre, 'Ana');
  assert.equal(agr([], { id: 'q' }).agregado, true);
});
test('mismo número con distinto tipo o país y sin id no choca', () => {
  const a = agregarEspera([{ id: 'a', dni: '11111111', tipoDoc: 'DNI', pais: 'AR' }], { dni: '11111111', tipoDoc: 'PAS', pais: 'UY' });
  assert.equal(a.length, 2);
  const b = agregarEspera([{ dni: '11111111', tipoDoc: 'DNI', pais: 'AR' }], { dni: '11.111.111', tipoDoc: 'dni', pais: 'ar' });
  assert.equal(b.length, 1);
});
