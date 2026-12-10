// Mini módulo de prueba del arreglador (no es parte del sistema real).
export function etiquetaFecha(iso) {
  const d = new Date(iso + 'T12:00:00');
  const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  return `${d.getDate()} de ${meses[d.getMonth() + 1]}`;
}
export function duracionTexto(min) {
  return min >= 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min} min`;
}
