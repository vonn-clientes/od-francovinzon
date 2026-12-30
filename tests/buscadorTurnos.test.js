import test from 'node:test';
import assert from 'node:assert/strict';
import { buscadorDeTurnos } from '../api/gestion/buscar.js';

const ev = { summary: 'Prueba Ñandú Gómez', description: 'Teléfono: 5493442000111\nDNI: 11.222.333\nEmail: a@b.com\nMotivo: Ajuste\nPaciente nuevo: No' };
test('encuentra por nombre en cualquier orden, DNI con o sin puntos y teléfono con espacios, 0 o 15', () => {
  for (const q of ['gomez prueba', 'nandu', 'ajuste gomez', '11222333', '11.222.333', '11 222 333', '3442 000111', '03442 15 000111', '+54 9 3442 000111', 'a@b.com']) assert.equal(buscadorDeTurnos(q)(ev), true, q);
});
test('no trae a cualquiera por las palabras fijas de la descripción', () => {
  for (const q of ['no', 'paciente', 'dni', 'gomez lopez', '99888777', '3442 000222']) assert.equal(buscadorDeTurnos(q)(ev), false, q);
});
