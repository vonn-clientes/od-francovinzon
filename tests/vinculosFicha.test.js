import test from 'node:test';
import assert from 'node:assert/strict';
import { clavesVinculo } from '../lib/vinculosFicha.js';
import { mismaPersonaEstricta } from '../lib/identidadTurno.js';
test('la misma persona da siempre las mismas claves', () => {
  assert.deepEqual(clavesVinculo({ id: 'e1', dni: '30.111.222', nombre: 'Juan Pérez', telefono: '3442 111222' }), ['t:e1', 'd:30111222']);
  const a = clavesVinculo({ nombre: 'Juan Pérez', telefono: '3442 111222' }), b = clavesVinculo({ nombre: 'PEREZ juan', telefono: '+54 9 3442 111222' });
  assert.equal(a.length, 1); assert.deepEqual(a, b);
});
test('el teléfono solo o el nombre solo no alcanzan', () => { assert.deepEqual(clavesVinculo({ telefono: '3442111222' }), []); assert.deepEqual(clavesVinculo({ nombre: 'Juan Perez' }), []); });
test('un apellido repetido en el registro no separa a la persona', () => {
  assert.equal(mismaPersonaEstricta({ nombre: 'Juan Perez', telefono: '3442111222' }, { nombre: 'Juan Perez', apellido: 'Perez', telefono: '3442111222' }), true);
  assert.equal(mismaPersonaEstricta({ nombre: 'Ana Perez', telefono: '3442111222' }, { nombre: 'Juan Perez', apellido: 'Perez', telefono: '3442111222' }), false);
});
