export function formatearMonto(n) {
  const c = Math.round(n * 100) / 100;
  return '$' + (Number.isInteger(c) ? String(c) : c.toFixed(2).replace('.', ','));
}
