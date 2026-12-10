const idDe = (p) => (p.id == null || p.id === '' ? null : String(p.id).trim());
// DNI/pasaporte: se ignoran puntos, guiones y espacios; se conservan las letras.
// Valores de relleno (muy cortos, todos ceros o con otros símbolos) no cuentan.
const dniDe = (p) => {
  const d = String(p.dni ?? '').replace(/[\s.\-]/g, '').toUpperCase();
  if (d.length < 6 || !/^[A-Z0-9]+$/.test(d) || /^0+$/.test(d)) return null;
  return d;
};
const claveDe = (v) => String(v ?? '').trim().toUpperCase();
const mismaPersona = (a, b) => {
  const ia = idDe(a);
  const ib = idDe(b);
  if (ia && ib) return ia === ib; // con id en ambos, solo cuenta el id
  const da = dniDe(a);
  // Sin id en alguno: el documento solo cuenta si coinciden también tipo y país.
  return !!da && da === dniDe(b) && claveDe(a.tipoDoc) === claveDe(b.tipoDoc) && claveDe(a.pais) === claveDe(b.pais);
};
// Devuelve {lista, agregado, existente}. Si la persona ya estaba, la lista queda igual,
// agregado es false y existente es el registro previo (para avisar en pantalla). Nunca deduplica por nombre.
export function agregarEspera(lista, p) {
  const existente = lista.find((x) => mismaPersona(x, p));
  return existente ? { lista, agregado: false, existente } : { lista: [...lista, p], agregado: true, existente: null };
}
