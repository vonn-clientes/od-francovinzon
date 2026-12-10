// Misma persona: mismo id, o mismo tipo y número de documento (sin tipo = dni).
const id = (x) => (x?.id != null && x.id !== '' ? String(x.id) : null);
const doc = (x) => {
  const num = x?.documento ?? x?.dni;
  if (num == null || String(num).trim() === '') return null;
  const tipo = x?.tipoDocumento || 'dni';
  return `${String(tipo).toLowerCase()}:${String(num).trim()}`;
};
// Si los dos tienen id y son distintos, son personas distintas (aunque compartan documento).
const mismo = (a, b) => {
  if (id(a) && id(b)) return id(a) === id(b);
  return !!doc(a) && doc(a) === doc(b);
};

// Devuelve siempre una lista (copia). Lleva además `agregado` (true/false); si es false,
// `existente` es el registro que ya estaba y `descartado` los datos nuevos no guardados.
export function agregarEspera(lista, p) {
  const existente = lista.find(x => mismo(x, p));
  if (existente) return Object.assign([...lista], { agregado: false, existente, descartado: p });
  return Object.assign([...lista, p], { agregado: true });
}
