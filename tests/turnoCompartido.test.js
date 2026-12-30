import test from 'node:test';
import assert from 'node:assert/strict';
import { separarNombres, sugerirTurnoCompartido, claveCompartido } from '../lib/turnoCompartido.js';

test('separa nombres de un turno compartido', () => {
  assert.deepEqual(separarNombres('Martina Y Benja Ejemplo'), ['Martina Ejemplo', 'Benja Ejemplo']);
  assert.deepEqual(separarNombres('Juan Pérez y Ana Gómez'), ['Juan Pérez', 'Ana Gómez']);
  assert.equal(separarNombres('Ana Rios'), null);
  assert.equal(separarNombres('Yanina Gómez'), null);
});

test('sugiere la ficha de cada persona por teléfono, apellido y nombre', () => {
  const fichas = [
    { fichaId: 'A', nombre: 'Martina', apellido: 'Ejemplo', telefono: '3814000222' },
    { fichaId: 'B', nombre: 'Benjamin', apellido: 'Ejemplo', telefono: '3814000222' },
    { fichaId: 'C', nombre: 'Benjamin', apellido: 'Valdez', telefono: '3442000467' },
  ];
  const r = sugerirTurnoCompartido({ nombre: 'Martina Y Benja Ejemplo', telefono: '5493814000222' }, fichas);
  assert.deepEqual(r.map((x) => x.sugerida?.id), ['A', 'B']);
  assert.equal(sugerirTurnoCompartido({ nombre: 'Ana Rios', telefono: '1' }, fichas), null);
});

test('sin teléfono en común no sugiere', () => {
  const fichas = [{ fichaId: 'B', nombre: 'Benjamin', apellido: 'Ejemplo', telefono: '1111111111' }];
  const r = sugerirTurnoCompartido({ nombre: 'Martina y Benja Ejemplo', telefono: '3814000222' }, fichas);
  assert.equal(r[1].sugerida, null);
});

test('clave estable', () => {
  assert.equal(claveCompartido({ nombre: 'Martina Y Benja  Ejemplo', telefono: '+54 9 381 400-0222', dni: '' }), claveCompartido({ nombre: 'martina y benja ejemplo', telefono: '3814000222' }));
});
