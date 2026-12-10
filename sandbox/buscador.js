const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function buscar(lista, q) { const n = norm(q); return lista.filter((x) => norm(x.nombre).includes(n)); }
