export function telefonoFicha(t) {
  const d = String(t).replace(/\D/g, '');
  return d.length === 10 ? `${d.slice(0, 4)} ${d.slice(4, 6)}-${d.slice(6)}` : d;
}
