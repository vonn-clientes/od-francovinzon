export function emailValido(e) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e ?? '').trim()); }
// Solo se exige al cargar o cambiar el mail; una ficha con mail viejo sin tocar se puede guardar igual.
export function mailGuardable(nuevo, anterior) { return String(nuevo ?? '') === String(anterior ?? '') || emailValido(nuevo); }
