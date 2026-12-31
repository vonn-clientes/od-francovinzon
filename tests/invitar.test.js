import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('la invitación dice quién vino solo si esa persona aceptó y no depende de que la base la tenga', () => {
  const sql = leer('supabase/invitaciones.sql'); assert.match(sql, /case when z\.nombrar then/); assert.match(sql, /nombrar boolean not null default false/); assert.match(leer('api/reservar.js'), /invitaNombre === true && !r\.turno\.otro/); assert.match(sql, /t\.paciente_nuevo and t\.inicio>now\(\)/);
  assert.match(leer('api/reservar.js'), /accion: 'anotar'.*\.catch\(/); assert.match(leer('turnos/index.html'), /conNombre = false/); assert.match(leer('privacidad/index.html'), /Sin su sí, nunca te decimos quién vino/);
});
