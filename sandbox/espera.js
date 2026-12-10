import { minutosHora } from './turnos.js';
export function ordenarEspera(ts) { return [...ts].sort((a, b) => minutosHora(a.hora) - minutosHora(b.hora)); }
