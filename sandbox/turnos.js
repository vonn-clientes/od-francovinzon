export function ordenarTurnos(ts) { return [...ts].sort((a, b) => (a.hora > b.hora ? 1 : -1)); }
