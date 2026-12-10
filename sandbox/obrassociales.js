const norm = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
export function buscarObraSocial(lista, q) { const n = norm(q); return lista.filter((x) => norm(x).includes(n)); }
