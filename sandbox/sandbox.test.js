import test from 'node:test';
import assert from 'node:assert/strict';
import { duracionTexto } from './turnos.js';
test('duración en horas y minutos', () => { assert.equal(duracionTexto(90), '1 h 30 min'); });
test('duración corta', () => { assert.equal(duracionTexto(30), '30 min'); });
