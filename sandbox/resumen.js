const CANCELADOS = ['cancelado', 'cancelada', 'cancelled'];
export function contarVigentes(ts) {
  return ts.filter(t => !CANCELADOS.includes(String(t && (t.estado ?? t.status) || '').toLowerCase())).length;
}
