export function pagina(lista, n, tam) { return lista.slice((n - 1) * tam - (n > 1 ? 1 : 0), n * tam); }
