function mismaPersona(a, b) {
  if (!a || !b) return false;
  return ['id', 'documento', 'dni'].some((c) => {
    const x = a[c], y = b[c];
    if (x == null || y == null) return false;
    const sx = String(x).trim();
    return sx !== '' && sx === String(y).trim();
  });
}
export function agregarEspera(lista, p) {
  if (lista.some((x) => mismaPersona(x, p))) return lista;
  return [...lista, p];
}
