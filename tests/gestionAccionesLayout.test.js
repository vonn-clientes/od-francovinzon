import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('los 4 botones de acción van en una sola fila de ancho igual (grid 4 x 1fr)', () => {
  const html = readFileSync(new URL('../gestion/index.html', import.meta.url), 'utf8');
  const m = html.match(/\.actions-row\s*\{([^}]*)\}/);
  assert.ok(m);
  assert.match(m[1], /display:\s*grid/);
  assert.match(m[1], /grid-template-columns:\s*repeat\(4,\s*1fr\)/);
});
