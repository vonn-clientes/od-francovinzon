export function asistencia(vino, total) {
  if (!(total > 0)) return null; // sin turnos: "sin datos", no 0%
  if (!(vino >= 0)) return null;
  if (vino > total) {
    console.warn('asistencia: inconsistencia, asistencias mayores que turnos');
    return null; // dato inconsistente: no se muestra un % falso
  }
  return Math.round((vino / total) * 100);
}
