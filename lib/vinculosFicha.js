// Asignación a mano de una ficha a un turno/persona. Se guarda aparte y es permanente: antes solo se
// deducía por nombre + teléfono al recargar, y si algo no coincidía exacto la asignación "se perdía".
import { rpcConsolidados } from './consolidadosSupabase.js';
import { normalizarDni, normalizarTelefonoMapeo } from './pacientesSheet.js';
import { palabrasNombre, mismaPersonaEstricta } from './identidadTurno.js';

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
export async function moverVinculos(de, a, op) { return (await rpcConsolidados('consultorio_vinculos_mover', { p_de: de, p_a: a }, op))?.ok === true; }
// Devuelve una función persona → fichaId ('' si no hay asignación a mano). Si la base falla, no asigna nada.
export async function buscarVinculos(personas, op) {
  const claves = [...new Set(personas.flatMap(clavesVinculo))];
  const m = claves.length ? (await rpcConsolidados('consultorio_vinculos_buscar', { p_claves: claves }, op)) || {} : {};
  const buscar = (p) => clavesVinculo(p).map((c) => m[c]).find(Boolean) || '';
  buscar.delTurno = (p) => (p.id && m[`t:${p.id}`]) || ''; // solo lo asignado a ESE turno
  return buscar;
}
// Única regla turno → ficha para todos los paneles. Orden: asignado a mano a ese turno; DNI exacto (de una
// sola ficha); asignado a mano a esa persona; y sin DNI (o con uno de relleno), nombre completo + teléfono.
export function armarResolver(filas, vinculo) {
  const conFicha = filas.filter((f) => f.fichaId), porDni = new Map();
  for (const f of conFicha) {
    const d = normalizarDni(f.dni);
    if (d) porDni.set(d, porDni.has(d) && porDni.get(d) !== f.fichaId ? null : f.fichaId); // null = duda
  }
  return (p) => {
    const turno = vinculo.delTurno(p); if (turno) return turno;
    const d = normalizarDni(p.dni);
    if (d) return porDni.get(d) || vinculo(p);
    const ids = new Set(conFicha.filter((f) => mismaPersonaEstricta({ nombre: p.nombre, telefono: p.telefono }, { nombre: f.nombre, apellido: f.apellido, telefono: f.telefono })).map((f) => f.fichaId));
    // Padre e hijo con igual nombre y celular: no se adivina, ni siquiera por una asignación anterior.
    return ids.size > 1 ? '' : vinculo(p) || [...ids][0] || '';
  };
}
