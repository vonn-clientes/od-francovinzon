const aMinutos = (h) => { const [hh, mm] = String(h).split(':'); return Number(hh) * 60 + Number(mm || 0); };
export function ordenarTurnos(ts) { return [...ts].sort((a, b) => aMinutos(a.hora) - aMinutos(b.hora)); }
