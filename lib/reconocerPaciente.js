// ¿Esta persona ya es paciente? Se busca por todos los medios antes de marcarla como nueva: el DNI puede
// venir con un número mal, el nombre mal escrito o incompleto, el celular cambiado o la ficha sin DNI.
// Puro y con pruebas. Nunca se le dice a la persona con quién coincide.
import { tokensNombre } from './identidadTurno.js';
import { mismoTelefono } from './charlaTurnos.js';

// Distancia de edición con intercambio de vecinos ("46861050" ↔ "46816050" = 1), cortada en `max`.
export function distancia(a, b, max = 2) {
  if (a === b) return 0; if (Math.abs(a.length - b.length) > max) return max + 1;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    const c = a[i - 1] === b[j - 1] ? 0 : 1;
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
  }
  return d[a.length][b.length];
}
// Como suena: Vinzón/Vinson, Yésica/Jessica, Gonzales/González.
const suena = (t) => t.replace(/h/g, '').replace(/v/g, 'b').replace(/z/g, 's').replace(/c(?=[ei])/g, 's').replace(/qu|k/g, 'c').replace(/^[jy]/, 'y').replace(/ll/g, 'y').replace(/(.)\1/g, '$1');
// Marcos/Marcas no importa, pero Martín/Martina o Mario/María pueden ser hermanos: esa diferencia no es un error de tipeo.
const soloGenero = (x, y) => x !== y && x.replace(/[aeo]$/, '') === y.replace(/[aeo]$/, '');
const palabra = (a, b) => { const x = suena(a), y = suena(b); return x === y || distancia(x, y, 2) <= (Math.min(x.length, y.length) >= 8 ? 2 : Math.min(x.length, y.length) >= 5 ? 1 : 0); };
const partes = (n) => [...new Set(tokensNombre(n || '').split(' '))].filter((t) => t.length > 1 && !['de', 'del', 'la', 'las', 'los', 'di', 'da'].includes(t));

// Todas las palabras del nombre más corto (mínimo dos) aparecen en el más largo.
// 'cuidado': acepta errores de tipeo pero no Martín/Martina. 'estricto': las palabras suenan igual.
export function mismoNombre(a, b, modo = '') {
  const igual = modo === 'estricto' ? (t, u) => suena(t) === suena(u) : modo === 'cuidado' ? (t, u) => palabra(t, u) && !soloGenero(suena(t), suena(u)) : palabra;
  const x = partes(a), y = partes(b); const [c, l] = x.length <= y.length ? [x, [...y]] : [y, [...x]];
  if (c.length < 2) return false;
  return c.every((t) => { const i = l.findIndex((u) => igual(t, u)); if (i < 0) return false; l.splice(i, 1); return true; });
}
// Un solo número mal, de más, de menos o cambiado de lugar.
export const dniCerca = (a, b) => a.length >= 7 && b.length >= 7 && distancia(a, b, 1) <= 1;

const telCerca = (a, b) => { const x = String(a || '').replace(/\D/g, '').slice(-10), y = String(b || '').replace(/\D/g, '').slice(-10); return x.length === 10 && y.length === 10 && distancia(x, y, 1) <= 1; };

// null = no está en la base (paciente nuevo). `seguro`: nombre y celular iguales, y la ficha no tiene otro DNI.
// `casi`: mismo nombre, mismo celular (o con un número mal) y el DNI con un solo número distinto: es la misma persona que se equivocó.
export function buscarConocido({ nombre, dni, tel }, filas) {
  let mejor = null;
  for (const f of filas) {
    const n = mismoNombre(nombre, f.nombre), t = Boolean(f.tel) && mismoTelefono(f.tel, tel), d = Boolean(f.dni) && dniCerca(f.dni, dni);
    // El celular solo no alcanza (familias), ni un DNI parecido solo (hermanos con DNI seguidos).
    const apellido = partes(nombre).some((x) => partes(f.nombre).some((y) => palabra(x, y)));
    const puntos = n && t ? 4 : n && d ? 3 : t && d && apellido && partes(nombre)[0] && !otraPersona(nombre, f.nombre) ? 2 : n ? 1 : 0;
    if (puntos > (mejor?.puntos || 0) || (puntos && puntos === mejor?.puntos && f.fichaId && !mejor.fichaId)) mejor = {
      puntos, nombre: f.nombre, fichaId: f.fichaId || '', dni: f.dni || '', tel: t, seguro: puntos === 4 && !f.dni && mismoNombre(nombre, f.nombre, 'cuidado'),
      casi: d && f.dni !== dni && (t || telCerca(f.tel, tel)) && mismoNombre(nombre, f.nombre, 'estricto'),
    };
  }
  return mejor;
}
// Mismo celular y DNI casi igual suele ser un hermano: si los dos nombres están completos y difieren, es otra persona.
function otraPersona(a, b) { const x = partes(a), y = partes(b); return x.length >= 2 && y.length >= 2 && x.filter((t) => y.some((u) => palabra(t, u))).length < 2; }
