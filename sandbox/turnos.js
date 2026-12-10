// "9:00" vs "10:00": como texto "10" < "9"; se compara por minutos del día.
export function minutosHora(h) {
  const [hh, mm] = String(h ?? '').split(':');
  return (parseInt(hh, 10) || 0) * 60 + (parseInt(mm, 10) || 0);
}
export function ordenarTurnos(ts) { return [...ts].sort((a, b) => minutosHora(a.hora) - minutosHora(b.hora)); }
