// Devuelve null si no hay turnos (sin datos, no es 0%).
// Si vino > total los datos son inconsistentes: se avisa (solo números) y se topa en 100.
export function asistencia(vino, total) {
  if (!(total > 0)) return null;
  const v = Math.max(vino || 0, 0);
  if (v > total) {
    console.warn(`asistencia inconsistente: vino=${v} > total=${total}`);
    return 100;
  }
  return Math.round((v / total) * 100);
}
