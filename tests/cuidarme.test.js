import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const B = JSON.parse(readFileSync(new URL('../cuenta/consejos.json', import.meta.url))), FUENTE = readFileSync(new URL('../cuenta/cuidarme.js', import.meta.url), 'utf8');
const { grupoEdad } = await import('../lib/resumenPaciente.js');
// Lo que todavía tiene que aprobar Franco no se publica.
const FALTA_APROBAR = ['c003', 'c027', 'c028', 'c029', 'c037', 'c061', 'c077', 'c081', 'c090', 'c093', 'c095', 'c099', 'c100', 'c116', 'c131', 'c141', 'l02', 'l08', 'l11', 'l12', 'l16', 'l17', 'p08', 'p11'];
function armar(D, guardado, dia = '2026-12-30') {
  // Un DOM mínimo: alcanza para leer el texto que se muestra.
  const h = (tag, props, ...hijos) => ({ tag, props, txt: hijos.flat(9).filter((x) => x != null && x !== false).map((x) => (typeof x === 'object' ? x.txt : String(x))).join(' '), append() {}, addEventListener() {} }), boton = (c, t, f) => h('button', {}, ...[t].flat()), ls = new Map(guardado ? [['x', '']] : []);
  const c = { window: { Esmalte: { vestir() {}, esNoche: () => false }, Juegos: () => () => h('div'), Marco: () => ({ tarjeta: () => h('div'), logro() {} }), Album: () => ({ tarjeta: () => h('div'), borrarTodo() {} }), Alineadores: () => ({ tarjeta: () => h('div') }) }, localStorage: { getItem: (k) => ls.get(k) ?? (k.startsWith('cuidarme:') && guardado ? JSON.stringify(guardado) : null), setItem: (k, v) => ls.set(k, v), removeItem: (k) => ls.delete(k) }, fetch: async () => ({ ok: true, json: async () => B }), navigator: {}, document: {}, Intl: { DateTimeFormat: class { format() { return dia; } } }, Date, Math, Set, Map, Object, JSON, Promise, setTimeout, String, Array };
  vm.runInNewContext(FUENTE, c); const x = c.window.Cuidarme({ h, boton, I: () => ({ txt: '' }), hoja() {}, cerrar() {}, toast() {}, redibujar() {}, lucia() {}, sacar() {} }); x.usar('a@b.com', { id: 'yo', nombre: 'Ana' }, D); return x;
}
test('consejos: nada sin aprobar, sin precios ni remedios, y siempre con texto', () => {
  const t = JSON.stringify(B); for (const i of FALTA_APROBAR) assert.ok(!t.includes(`"i":"${i}"`), i);
  assert.ok(!/ibuprofeno|amoxicilina|paracetamol|\$\s?\d/i.test(t)); assert.ok(B.c.length > 100 && B.c.every((i) => i.t && i.x && i.p.length));
  for (const s of B.s) assert.ok(B.p.some((p) => p.i === s.c), s.i);
});
test('consejo del día: el mismo todo el día, distinto al otro, y sin contradecir a quien tiene brackets', async () => {
  const D = { grupo: 'adulto', resumen: { momento: 'ortodoncia', consejo: 'x' } }, uno = armar(D); await uno.leer(); const t = uno.tarjetaConsejo().txt; assert.equal(uno.tarjetaConsejo().txt, t);
  const otro = armar(D, null, '2026-12-31'); await otro.leer(); assert.notEqual(otro.tarjetaConsejo().txt, t); const vistos = new Set();
  for (let n = 1; n <= 28; n += 1) { const x = armar(D, null, `2027-02-${String(n).padStart(2, '0')}`); await x.leer(); const s = x.tarjetaConsejo().txt; assert.ok(!/Chicle sí|frutos secos/.test(s)); vistos.add(s); } assert.equal(vistos.size, 28);
});
test('recién operado: solo lo que indicó el consultorio, ningún consejo general', async () => {
  const x = armar({ grupo: 'adulto', resumen: { momento: 'reciente', consejo: 'Seguí las indicaciones que te dio Franco.' } }); await x.leer(); assert.match(x.tarjetaConsejo().txt, /Para estos días.*indicaciones que te dio Franco/);
});
test('chicos: nunca consejos de tabaco, enjuagues o pastas de adulto', async () => {
  for (let n = 1; n <= 28; n += 1) { const x = armar({ grupo: 'chico', resumen: { momento: 'normal' } }, null, `2027-02-${String(n).padStart(2, '0')}`); await x.leer(); assert.ok(!/fum|cigarr|1350|embaraz|alcohol/i.test(x.tarjetaConsejo().txt)); }
});
test('plan y racha: sangrado lleva a la pasta para encías y a contárselo a Franco; la racha perdona un día', async () => {
  const x = armar({ grupo: 'adulto', resumen: {} }, { r: { sangra: 2, sensible: 0, aprieta: 0, entre: 0, toma: 'mate', fuma: 0, tengo: [] }, cep: { '2026-12-30': 1, '2026-12-28': 3, '2026-12-27': 1 } }); await x.leer();
  const v = x.vista().txt; assert.match(v, /Pasta para encías/); assert.match(v, /las encías te sangran seguido/); assert.match(v, /lengua/); assert.match(x.tarjetaCepillo().txt, /3 racha/);
});
test('edad en grupos, no en años', () => {
  const h = Date.parse('2026-12-30T12:00:00Z'); assert.deepEqual(['2022-01-01', '2018-05-10', '2010-05-10', '1990-02-01', '1950-01-01', '', '30/02/1990'].map((n) => grupoEdad(n, h)), ['peque', 'chico', 'joven', 'adulto', 'mayor', '', '']);
});
