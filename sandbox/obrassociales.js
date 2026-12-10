const base = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
export function buscarObraSocial(lista, q) { const n = base(q); return lista.filter((x) => base(x).includes(n)); }
