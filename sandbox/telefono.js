export function formatearTelefono(t) { return String(t).replace(/\D/g, ''); }

// Solo para mostrar en pantalla (ficha); no usar para guardar ni comparar.
export function mostrarTelefono(t) {
  const d = formatearTelefono(t);
  const m = d.match(/^(\d{4})(\d{2})(\d{4})$/);
  return m ? `${m[1]} ${m[2]}-${m[3]}` : d;
}
