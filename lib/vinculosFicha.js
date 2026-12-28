// Asignación a mano de una ficha a un turno/persona. Se guarda aparte y es permanente: antes solo se
// deducía por nombre + teléfono al recargar, y si algo no coincidía exacto la asignación "se perdía".
import { rpcConsolidados } from './consolidadosSupabase.js';
import { normalizarDni, normalizarTelefonoMapeo } from './pacientesSheet.js';
import { palabrasNombre } from './identidadTurno.js';

export function clavesVinculo({ id, dni, nombre, telefono }) {
  const d = normalizarDni(dni), t = normalizarTelefonoMapeo(telefono), n = palabrasNombre(nombre || '');
  // Con DNI, la persona es el DNI. Sin DNI, nombre completo + teléfono: el teléfono solo nunca alcanza.
  return [id && `t:${id}`, d ? `d:${d}` : (n && t && `p:${n}|${t}`)].filter(Boolean);
}
export async function guardarVinculo(persona, fichaId, op) {
  const claves = clavesVinculo(persona);
  if (!claves.length || !fichaId) return false;
  return (await rpcConsolidados('consultorio_vinculos_guardar', { p_claves: claves, p_ficha: fichaId }, op))?.ok === true;
}
export async function quitarVinculo(persona, fichaId, op) { const c = clavesVinculo(persona); if (c.length && fichaId) await rpcConsolidados('consultorio_vinculos_quitar', { p_claves: c, p_ficha: fichaId }, op); }
export async function moverVinculos(de, a, op) { await rpcConsolidados('consultorio_vinculos_mover', { p_de: de, p_a: a }, op); }
// Devuelve una función persona → fichaId ('' si no hay asignación a mano). Si la base falla, no asigna nada.
export async function buscarVinculos(personas, op) {
  const claves = [...new Set(personas.flatMap(clavesVinculo))];
  const m = claves.length ? (await rpcConsolidados('consultorio_vinculos_buscar', { p_claves: claves }, op)) || {} : {};
  return (p) => clavesVinculo(p).map((c) => m[c]).find(Boolean) || '';
}
