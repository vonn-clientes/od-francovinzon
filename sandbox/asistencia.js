export function asistencia(vino, total) {
  if (!(total > 0)) return 0;
  if (vino > total) {
    console.warn(`asistencia: inconsistencia, vino (${vino}) mayor que total (${total})`);
    return 100;
  }
  return Math.round((vino / total) * 100);
}
