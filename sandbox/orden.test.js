import test from 'node:test';
import assert from 'node:assert';
import { ordenarTurnos } from './turnos.js';
import { ordenarEspera } from './espera.js';
const datos = [{ hora: '10:00' }, { hora: '9:00' }, { hora: '9:30' }, { hora: '09:15' }];
const esperado = ['9:00', '09:15', '9:30', '10:00'];
test('turnos ordenados por hora', () => assert.deepEqual(ordenarTurnos(datos).map((t) => t.hora), esperado));
test('espera ordenada por hora', () => assert.deepEqual(ordenarEspera(datos).map((t) => t.hora), esperado));
