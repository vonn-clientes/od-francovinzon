import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('la invitación nunca dice quién vino y no depende de que la base la tenga', () => {
  const sql = leer('supabase/invitaciones.sql'); assert.doesNotMatch(sql, /paciente_nombre|telefono/); assert.match(sql, /t\.paciente_nuevo and t\.inicio>now\(\)/);
  assert.match(leer('api/reservar.js'), /accion: 'anotar'.*\.catch\(/); assert.match(leer('turnos/index.html'), /Prefiero que no/); assert.match(leer('privacidad/index.html'), /nunca quiénes/);
});
