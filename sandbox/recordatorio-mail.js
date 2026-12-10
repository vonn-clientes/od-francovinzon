import { emailValido } from './validar.js';
export function puedeEnviarMail(e) { return emailValido(e); }
// Devuelve el aviso visible si no se puede enviar (sin escribir el mail), o null si está todo bien.
export function avisoRecordatorio(idPaciente, mail) {
  if (puedeEnviarMail(mail)) return null;
  const aviso = `mail inválido, recordatorio no enviado (paciente ${idPaciente})`;
  console.warn(aviso);
  return aviso;
}
