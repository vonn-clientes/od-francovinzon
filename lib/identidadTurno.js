// Identidad turno↔ficha SIN dudas. Una persona del turno es "la misma" que una fila con ficha solo si:
//   - los dos tienen DNI y es idéntico, o
//   - alguno no tiene DNI y coinciden EXACTO el nombre completo (sin importar el orden de las palabras,
//     tildes ni mayúsculas) Y el teléfono.
// El teléfono solo nunca alcanza (chicos con el teléfono de los padres). Todo lo demás es "sin ficha"
// y lo asigna Fausto en /admin → Pacientes sin ficha.
import { normalizarDni, normalizarTelefonoMapeo } from './pacientesSheet.js';

export function tokensNombre(...partes) {
  return partes.join(' ').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9ñ\s]/g, ' ').split(/\s+/).filter(Boolean).sort().join(' ');
}

// Igual, sin palabras repetidas: "Juan Perez" + apellido "Perez" es la misma persona que "Juan Perez".
// En la ficha a veces se anota algo al lado del nombre ("Perez (Alergica a ...)"): eso nunca se le muestra al paciente.
export const sinNotas = (n) => String(n || '').replace(/\s*[([{].*$/, '').replace(/\s+/g, ' ').trim();
export const palabrasNombre = (...partes) => [...new Set(tokensNombre(...partes).split(' '))].join(' ');

export function mismaPersonaEstricta(a, b) {
  const da = normalizarDni(a.dni), db = normalizarDni(b.dni);
  if (da && db) return da === db;
  const ta = normalizarTelefonoMapeo(a.telefono), tb = normalizarTelefonoMapeo(b.telefono);
  if (!ta || ta !== tb) return false;
  const na = palabrasNombre(a.nombre || '', a.apellido || ''), nb = palabrasNombre(b.nombre || '', b.apellido || '');
  return !!na && na === nb;
}

// ¿El nombre `corto` está contenido palabra por palabra en `largo`? (ej. "Juan Perez" → "Juan Carlos Perez").
// Solo en ese caso se puede completar un nombre automáticamente; si difieren (otra persona o error
// de tipeo) no se pisa ningún dato: lo resuelve una persona.
export function esExtensionDeNombre(corto, largo) {
  const c = tokensNombre(corto || '').split(' ').filter(Boolean);
  const l = new Set(tokensNombre(largo || '').split(' ').filter(Boolean));
  return c.length > 0 && c.every((w) => l.has(w));
}
