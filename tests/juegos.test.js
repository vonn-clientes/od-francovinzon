import test from 'node:test'; import assert from 'node:assert/strict'; import vm from 'node:vm'; import { readFileSync } from 'node:fs';
const c = { window: {} }; vm.runInNewContext(readFileSync(new URL('../cuenta/motor-juegos.js', import.meta.url), 'utf8'), c); const M = c.window.Motor;
const frases = JSON.parse(readFileSync(new URL('../cuenta/frases.json', import.meta.url)));
test('pastas: los primeros 200 niveles tienen salida y ninguno se repite', () => {
  const vistos = new Set();
  for (let n = 1; n <= 200; n += 1) { const p = M.pastas(n); assert.ok(p, `nivel ${n}`); let t = p.tubos; for (const [a, b] of M.salida(t)) { assert.ok(M.puede(t, a, b)); t = M.pasar(t, a, b); } assert.ok(M.listo(t), `nivel ${n}`); vistos.add(JSON.stringify(p.tubos)); }
  assert.equal(vistos.size, 200);
});
test('tríos: el tablero arranca sin líneas hechas y con jugada; limpiar siempre lo deja completo', () => {
  for (let n = 1; n <= 60; n += 1) { const k = M.trios(n), r = M.azar(`t${n}`); let b = M.nuevo(k.tipos, r); assert.equal(M.lineas(b).length, 0); assert.ok(M.hayJugada(b)); const [i, j] = M.jugadas(b)[0]; b = M.cambio(b, i, j); let x; while ((x = M.limpiar(b, k.tipos, r, [i, j]))) { b = x.tablero; assert.ok(b.every((p) => p && p.t < k.tipos)); } }
});
test('la dificultad sube y no se pasa de lo posible', () => {
  assert.ok(M.manchas(1).meta < M.manchas(20).meta); const lejos = M.manchas(5000), salen = lejos.dura / lejos.cada * (1 - lejos.dientes); assert.ok(lejos.meta * 1.4 < salen, 'tres estrellas se pueden');
  for (const n of [1, 10, 100, 5000]) { const p = M.parejas(n, 14); assert.equal(p.cartas.length % 2, 0); assert.ok(p.cartas.length <= 24 && p.errores >= p.cartas.length / 2); }
});
test('verdad o mito: frases sin repetir, con explicación y sin raya larga', () => {
  assert.ok(frases.length >= 110); assert.equal(new Set(frases.map((f) => f[0])).size, frases.length);
  for (const [t, v, por] of frases) { assert.ok(v === 0 || v === 1); assert.ok(por.length > 5 && t.length < 100, t); assert.ok(!/[—–]/.test(t + por)); }
});
