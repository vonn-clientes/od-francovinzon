import test from 'node:test';
import assert from 'node:assert/strict';
import { duracionTexto } from './turnos.js';
test('duración en horas y minutos', () => { assert.equal(duracionTexto(90), '1 h 30 min'); });
test('duración corta', () => { assert.equal(duracionTexto(30), '30 min'); });
import { etiquetaFecha } from './turnos.js';
import { textoRecordatorio } from './recordatorios.js';
test('mes correcto en etiqueta', () => {
  assert.equal(etiquetaFecha('2030-12-09'), '9 de diciembre');
  assert.equal(etiquetaFecha('2030-03-05'), '5 de marzo');
});
test('mes correcto en recordatorio', () => {
  assert.equal(textoRecordatorio('Ana', '2030-03-05'), 'Hola Ana, te esperamos el 5 de marzo.');
});
