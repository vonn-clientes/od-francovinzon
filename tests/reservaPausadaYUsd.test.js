import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (r) => readFileSync(new URL(r, import.meta.url), 'utf8');

test('reservar.js: la reserva online pausada se corta en el servidor antes de conversar o agendar', () => {
  const src = leer('../api/reservar.js');
  const iPausa = src.indexOf("return res.status(200).json({ pausada: true })");
  assert.ok(iPausa > 0, 'falta el chequeo de pausa');
  assert.ok(iPausa < src.indexOf('await charlar('), 'el chequeo debe ir antes de la charla');
  // Ya no se puede crear un turno mandando fecha y hora directo: solo la charla, que aplica las reglas.
  assert.ok(!src.includes('consultorio_agenda_crear_turno'));
  assert.ok(src.indexOf("accion === 'cancelar'") < iPausa);
  assert.match(leer('../lib/turnosOnline.js'), /obtenerReservaOnlinePausada\(\)/);
});

test('admin.js: los cobros en dólares no se suman a los pesos', () => {
  const src = leer('../api/gestion/admin.js');
  const i = src.indexOf('async function calcularFinanzasPacientes');
  const cuerpo = src.slice(i, i + 12000);
  assert.ok(cuerpo.includes("m.monedaHaber === 'USD'"));
  assert.ok(cuerpo.indexOf("m.monedaHaber === 'USD'") < cuerpo.indexOf('ingresosPorDia[fechaISO] ='));
  assert.ok(cuerpo.includes('cobrosUsdPorMes'));
});
