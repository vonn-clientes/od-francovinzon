export function minutos(h) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(h ?? '').trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : Infinity;
}
export function compararHora(a, b) {
  const x = minutos(a), y = minutos(b);
  if (x !== y) return x < y ? -1 : 1;
  const s = String(a ?? ''), t = String(b ?? '');
  return s < t ? -1 : s > t ? 1 : 0;
}
