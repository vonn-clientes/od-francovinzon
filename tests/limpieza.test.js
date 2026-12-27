import { test } from 'node:test';
import assert from 'node:assert/strict';
import '../assets/limpieza.js';
import { estadisticasTratamientos } from '../lib/estadisticasTratamientos.js';

const L = globalThis.Limpieza;

test('limpieza: abreviaturas, piezas, caras y próximo turno', () => {
  const c = L.clasificar('Rest Est Dp De 11 p.t cond en 36');
  assert.equal(c.cat, 'clin');
  assert.deepEqual(c.tipos, ['restauracion']);
  assert.deepEqual(c.piezas, [11]);
  assert.deepEqual(c.caras, ['distal', 'palatino']);
  assert.equal(L.limpiar(c.hecho), 'Restauración estética dp de 11');
  assert.equal(L.limpiar(c.pend), 'Conducto en 36');
});

test('limpieza: arcos de ortodoncia y medidas no son piezas', () => {
  assert.deepEqual(L.clasificar('16X22 Niti Sup').piezas, []);
  assert.deepEqual(L.clasificar('016 niti inf y lig met en 44 45').piezas, [44, 45]);
  assert.deepEqual(L.clasificar('Apertura Cond En 45 23 Mm Desde C V').piezas, [45]);
  assert.deepEqual(L.clasificar('Extraccion De 16').tipos, ['extraccion']);
  assert.equal(L.limpiar('16x22 niti sup'), 'Arco 16x22 niti superior');
});

test('limpieza: pagos, planes y plata fuera del texto', () => {
  assert.equal(L.clasificar('Entrego 100000').cat, 'pago');
  assert.deepEqual(L.clasificar('Entrega X Brackets').concepto, ['ortodoncia_control']);
  assert.equal(L.clasificar('Entregue Protesis').cat, 'clin');
  assert.equal(L.clasificar('1} Cond En 13- 2}Rest 13').cat, 'plan');
  assert.equal(L.limpiar('tallado p perno en 15, 300.000 total entrego 100000'), 'Tallado p perno en 15');
});

test('limpieza: ficha usa el contexto para "Ajuste" y respeta lo cargado con IA', () => {
  const l = L.ficha([
    { tratamiento: '16X22 Niti Sup' }, { tratamiento: 'Ajuste' },
    { tratamiento: 'Restauración estética en pieza 36', trabajos: [{ tipo: 'restauracion', piezas: [36], caras: ['oclusal'] }], trabajosMotivo: 'Restauración estética en pieza 36', proximoTurno: 'Raspaje' },
    { tratamiento: '[ANULADO] rest 11', anulado: true },
  ]);
  assert.equal(l[1].categoria, 'ortodoncia_control');
  assert.equal(l[1].inferido, true);
  assert.equal(l[2].ia, true);
  assert.deepEqual(l[2].trabajos[0].piezas, [36]);
  assert.equal(l[2].pendiente, 'Raspaje');
  assert.equal(l[3].categoria, 'anulado');
});

test('estadísticas de tratamientos: conteos, meses, cobrado y pendientes', () => {
  const fichas = [
    { id: 'a', archivo: 'Ana', movimientos: [
      { fecha: '10/11/2026', tratamiento: 'Rest Est En 36', debe: '$80.000,00' },
      { fecha: '01/12/2026', tratamiento: 'Entrego 50000', haber: '$50.000,00' },
    ] },
    { id: 'b', archivo: 'Beto', movimientos: [
      { fecha: '01/09/2026', tratamiento: 'Apertura cond en 46 p.t obturar', debe: '$100.000,00' },
      { fecha: '02/09/2026', tratamiento: 'Rest 11', anulado: true },
    ] },
  ];
  const e = estadisticasTratamientos(fichas, '2026-12-27');
  assert.equal(e.calidad.movimientos, 2);
  assert.deepEqual(e.tipos.map((t) => t.tipo).sort(), ['conducto', 'restauracion']);
  assert.equal(e.cobradoPorGrupo.find((g) => g.grupo === 'restauraciones').ARS, 80000);
  assert.equal(e.pendientes.length, 1);
  assert.equal(e.pendientes[0].pendiente, 'Obturar');
  assert.deepEqual(e.piezas.map((p) => p.pieza).sort(), [36, 46]);
});
