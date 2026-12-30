// Lugares de un mes según el horario de atención, menos los que pisa un bloqueo. Función pura.
// Se mira lugar por lugar: un día bloqueado completo dura 24 h, pero solo saca los turnos que ese día se atendían.
import { toArgDate, pad2 } from './googleCalendar.js';

export function lugaresDelMes({ anio, mes, schedule, slotMinutes, bloqueos = [] }) {
  const paso = slotMinutes * 60000, dias = new Date(anio, mes, 0).getDate();
  const cerrados = bloqueos.map((b) => [new Date(b.inicio).getTime(), new Date(b.fin).getTime()]);
  let lugares = 0;
  for (let d = 1; d <= dias; d++) {
    const fecha = `${anio}-${pad2(mes)}-${pad2(d)}`;
    for (const [desde, hasta] of schedule[new Date(anio, mes - 1, d).getDay()] || []) {
      const fin = toArgDate(fecha, hasta).getTime();
      for (let t = toArgDate(fecha, desde).getTime(); t + paso <= fin; t += paso) {
        if (!cerrados.some(([a, b]) => a < t + paso && b > t)) lugares += 1;
      }
    }
  }
  return lugares;
}
