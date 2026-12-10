export function ordenarEspera(ts) { return [...ts].sort((a, b) => (a.hora > b.hora ? 1 : -1)); }
