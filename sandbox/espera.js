import { compararHora } from './horas.js';
export function ordenarEspera(ts) { return [...ts].sort((a, b) => compararHora(a.hora, b.hora)); }
