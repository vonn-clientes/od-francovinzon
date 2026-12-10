export function normalizarEmail(e) { return String(e == null ? '' : e).trim(); }
export function emailValido(e) {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(normalizarEmail(e));
}
