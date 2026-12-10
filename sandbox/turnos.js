import { compararHora } from './horas.js';
export function ordenarTurnos(ts) { return [...ts].sort((a, b) => compararHora(a.hora, b.hora)); }
