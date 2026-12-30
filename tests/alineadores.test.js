import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; import { mandarAlineadores } from '../lib/avisos.js';
const leer = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
test('el aviso de los alineadores sale una vez y no dice qué es', async () => {
  const salen = [], rpc = async (n) => (n === 'consultorio_alineador' ? [{ titular: true, nombre: null, celulares: [{ endpoint: 'a' }] }, { titular: false, nombre: 'Sofía Prueba', celulares: [{ endpoint: 'b' }, { endpoint: 'c' }] }] : { publica: 'x', privada: 'y', reloj: 'z' });
  assert.equal(await mandarAlineadores(rpc, async (s, d) => { salen.push(d); }), 3); assert.ok(salen.every((d) => !/alineador(es)?\b(?!")/i.test(JSON.parse(d).titulo + JSON.parse(d).texto))); assert.match(salen[1], /Sofía/); assert.doesNotMatch(salen[1], /Prueba/);
});
test('nadie le dice al paciente que se cambie solo el alineador', () => {
  const web = leer('tratamientos/alineadores-transparentes/index.html'); assert.doesNotMatch(web, /cada 1 o 2 semanas|Recibís tu kit|Juego de alineadores/); assert.match(web, /Cada cambio se hace en el consultorio/); assert.match(leer('lib/asistentePersonal.js'), /Nunca le digas que lo cambie solo/);
});
