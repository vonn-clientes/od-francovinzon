export function dniValido(d) { return /^\d{7,}$/.test(String(d).trim().replace(/[.\s]/g, '')); }
