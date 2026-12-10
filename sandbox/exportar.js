// El BOM (﻿) hace que Excel lea el archivo como UTF-8 y respete los acentos.
export function aCsv(filas) { return '﻿' + filas.map((f) => f.join(',')).join('\n'); }
