import { emailValido, normalizarEmail } from './validar.js';

// Devuelve el mail sin espacios si se puede enviar; si no, avisa al personal (sin escribir la dirección) y devuelve null.
export function mailParaEnviar(e, avisar = (m) => console.warn(m)) {
  const mail = normalizarEmail(e);
  if (emailValido(mail)) return mail;
  avisar('Recordatorio por mail NO enviado: el mail del paciente es inválido. Corregilo en su ficha.');
  return null;
}

export function puedeEnviarMail(e, avisar) { return mailParaEnviar(e, avisar) !== null; }
