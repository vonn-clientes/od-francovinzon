// BOM UTF-8 al inicio: sin él Excel abre el archivo como ANSI y rompe los acentos.
export function aCsv(filas) { return '﻿' + filas.map((f) => f.join(',')).join('\n'); }
