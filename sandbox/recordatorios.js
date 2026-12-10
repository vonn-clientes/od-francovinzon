// Mini módulo de prueba del arreglador (no es parte del sistema real).
export function textoRecordatorio(nombre, iso) {
  const d = new Date(iso + 'T12:00:00');
  const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  return `Hola ${nombre}, te esperamos el ${d.getDate()} de ${meses[d.getMonth() + 1]}.`;
}
