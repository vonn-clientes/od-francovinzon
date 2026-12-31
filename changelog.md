## 2026-12-28 (21) — El QR del consultorio crea la cuenta
- Desde la agenda, al tocar el nombre del paciente: "QR de la cuenta". El paciente lo escanea, pone correo y contraseña, y entra. Sin foto del DNI.
- Reemplaza a "Datos y QR": los datos los completa después, desde su cuenta. La secretaria los sigue editando como siempre.
- Si es un chico, el QR lo suma a la cuenta del padre o la madre. Si a la ficha le falta el DNI o el celular, los pide y los guarda.
- El código vence en 1 hora y es distinto del link de "Mis datos" que recibe quien saca turno por la web: con ese no se crea una cuenta.


## 2026-12-30 (4) — El botón de Lucía se entiende mejor
- La cara llena el círculo y lleva un globo con un destello que avisa que es un chat con inteligencia artificial (`assets/lucia-boton.webp`).

## 2026-12-30 (3) — Lucía, en su botón
- El chat ya no aparece abierto en Inicio: Lucía está en un círculo al lado de la barra de abajo, en todas las secciones. En la compu, en el menú del costado. Las preguntas sugeridas según el momento siguen al abrir el chat.

## 2026-12-30 (2) — Gracias por recomendarnos
- En Inicio, "Recomendar el consultorio": cada cuenta tiene su link (`/turnos/?i=`). Si alguien nuevo saca turno con él y viene, al día siguiente quien invitó ve el agradecimiento y gana la muela Rubí.
- Se dice el primer nombre de quien vino solo si esa persona tocó "Sí, decile" al sacar su propio turno. Si no, el agradecimiento va sin nombre; y puede elegir que no se cuente nada. Sin plata ni descuentos.
- Necesita `supabase/invitaciones.sql`. Sin eso, la app avisa que por ahora no se puede y los turnos salen igual.

## 2026-12-30 — Mi Consultorio: la app que acompaña
- **Para compartir en Instagram** (`cuenta/marco.js`): foto con cuatro marcos del consultorio, y la racha, la muela ganada o el nivel de un juego como imagen de historia (1080 × 1920), siempre con @od.francovinzon. Se arma en el teléfono; la foto no se sube. Una web no puede abrir la historia sola: usa el menú de compartir. Lo de un chico solo se guarda.
- **Primera vez con nosotros** (Inicio): foto del frente, quién lo recibe, qué traer y cuánto dura. Solo si el turno se dio como paciente nuevo y no tiene ninguna visita anterior (`esPrimeraVisita` en `lib/cuentas.js`).
- **Mis alineadores** (`cuenta/alineadores.js`, en Inicio): por cuál va, el turno del próximo cambio y el reloj de "Me los saqué para comer", con un aviso a los 45 minutos (`supabase/alineadores.sql`; el reloj de avisos pasa a correr hasta la 1). Cada cambio se hace en el consultorio: la app nunca le dice que pase al siguiente. La página de alineadores y Lucía dicen lo mismo.
- **El álbum de la sonrisa** (`cuenta/album.js`): una foto por mes con fecha, cómo la ve y qué nota; la nueva se acomoda sobre la anterior. Antes y ahora con barra, collage (Antes y ahora, Tira, Mosaico, Camino) y video armado en el teléfono. Todo en IndexedDB, por persona, sin subir nada: no se borra al cerrar sesión, sí al eliminar la cuenta.
- **Usuario de Instagram** en Cuenta, opcional: queda en `cuentas.datos.app.instagram`, sin pasar a la ficha ni a los paneles.
- **La voz de Lucía guía el cepillado** (`cuenta/voz/01.mp3` a `17.mp3`, en `cuenta/esmalte.js`): la primera vez se presenta y recién ahí arranca el reloj.
- **Pastas**: tres opciones de tres marcas por cada tipo (encías, sensibles, todos los días y blanqueadoras), con foto en `cuenta/productos/`. Sin foto cargada, queda el dibujo.
- **Juegos por niveles, sin último nivel** (`cuenta/juegos.js`, reglas en `cuenta/motor-juegos.js`, pruebas en `tests/juegos.test.js`): Cazá las manchas, Tríos, Ordená las pastas, Parejas y ¿Verdad o mito? (112 frases sacadas de los consejos publicados; no vuelven hasta haberlas visto todas). Cada nivel se arma solo a partir de su número. El avance queda en el teléfono.
- **Estética nueva** (`cuenta/cuidarme.css`, `cuenta/esmalte.js`): Inicio con un cielo que cambia con la hora, una muela 3D que se gira con el dedo (WebGL sin librerías; si el celular no puede, queda el logo) y el alambre del logo que avanza de la última visita a la próxima.
- **Cuidarme** (pestaña nueva, `cuenta/cuidarme.js`): plan con seis preguntas, consejo del día según la persona (sin IA), cepillado guiado (4 lados × afuera, adentro y donde se mastica, y la lengua), racha con muelas para coleccionar, cepillo nuevo cada tres meses, preguntas para Franco, lecturas y dos juegos (`cuenta/juegos.js`).
- **Las respuestas y los cepillados quedan solo en el teléfono.** No van al servidor, ni a la ficha, ni a Lucía. Al cerrar sesión se borran.
- `cuenta/consejos.json` trae solo lo publicable: 24 textos quedaron afuera hasta que Franco los apruebe (lista en `tests/cuidarme.test.js`). Las pastas van con nombre exacto y botón para guardar la imagen; la foto de cada una va en `cuenta/productos/<id>.png` y se activa con `"foto":true`.
- **Voz del cepillado:** cuando estén los audios, van en `cuenta/voz/01.mp3` a `18.mp3` y se activa con `VOZ = 1` en `cuenta/esmalte.js`.
- **Lucía:** invita según el momento de cada persona, dice que es IA desde el saludo y contesta dudas generales sin decir "no lo veo".
- **Confirmar que voy** aparece desde dos días antes (app y `/turno`; si Ayelén pidió la confirmación, sigue apareciendo).
- **Avisos:** el del mismo día pasa de dos horas a media hora antes, con un recordatorio amable de cepillarse. Al otro día de una visita anotada, "¿Cómo estuvo tu visita?" con el link a Google: si opinó, 6 meses sin pedirlo; si no, 60 días.
- **SQL a aplicar:** `supabase/opiniones.sql` y el horario nuevo de `supabase/avisos_reloj.sql` (cada 10 minutos). El reloj va antes que el código.

## 2026-12-30 — Revisión general (interno y externo)

- App del paciente: se va "Mi boca". Queda un resumen corto con frases fijas (`lib/resumenPaciente.js`); la API ya no manda piezas ni historia. Turnos de la familia en Inicio, datos frescos al volver y "Probar de nuevo" en los cortes.
- /admin: reordenado, quiénes tienen cuenta y si usan la app instalada, y métricas para decidir (`lib/metricasDecision.js`). Ocupación, porcentajes y dólares corregidos.
- /gestion: el recordatorio de los turnos online lleva su link, avisa cuando no guarda y se edita un turno sin moverlo.
- Turnos online: elegir escribiendo se confirma antes. Urgencias graves: texto fijo de guardia, sin depender de la IA.
- Web: "Abierto ahora" respeta fiestas y feriados, turno online en todas las páginas, 404 propia, privacidad al día.
- Seguridad: textos escapados en los paneles, QR de un solo uso, freno a claves equivocadas, cabeceras.
- SQL a aplicar: `uso_app.sql`, `metricas_decision.sql`, `ficha_por_identidad.sql` (todo anda igual si todavía no están).

## 2026-12-28 (20) — Número de pieza en la cuenta del paciente
- Cada trabajo y cada diente dice también su número: "Primera muela de abajo, izquierda (36)". Lucía lo dice igual.

## 2026-12-28 (19) — Arreglos en /pacientes
- La ficha se abre desde arriba (antes quedaba a la altura de la lista) y al volver, la lista queda donde estaba.
- El botón flotante ya no tapa "Recuperar" en Fichas borradas.

## 2026-12-28 (18) — Borrar fichas desde /pacientes
- Tacho en cada fila con confirmación que avisa qué tiene la ficha. Va a la papelera ("Fichas borradas", al final de la lista) y se recupera con sus vínculos. No se destruye nada: la historia clínica se conserva 10 años (ley 26.529). `supabase/papelera_fichas.sql` (aplicar antes de publicar).
- Nuevo paciente: sin DNI ni teléfono no se guarda.

## 2026-12-28 (17) — Cargar visita con obra social, y saldo a favor en verde
- Cargar visita: si el paciente tiene obra social no se exige el costo. Una sola pregunta con botones: "Lo cubre la obra social", "Pagó algo", "No sé, lo completa Ayelén". A la IA solo le llega que tiene obra social, nunca cuál.
- El movimiento guarda `cobertura` (`obra_social` / `a_completar`) y la ficha lo muestra al lado del $0. En los viejos se deduce de una prestación autorizada de la misma pieza.
- Pagar de más ya no figura como "DEBE $-15.000" en rojo: dice "a favor", en verde (ficha, movimientos y PDF).
- Recuperar contraseña: si el correo no sale ya no manda a WhatsApp; avisa, deja reintentar y queda registrado como alerta. Falta cargar `RESEND_API_KEY` en Vercel.

## 2026-12-28 (16) — El sitio público con la misma identidad
- Inicio, tratamientos, blog, obras sociales y Conocé al odontólogo con los colores y la letra de Mi Consultorio (`styles.css`, `alineadores.css`). Textos, orden y direcciones sin cambios.

## 2026-12-28 (15) — Una sola estética en los paneles y a quién llamar
- /gestion, /pacientes, /admin, carga de fotos y recetas usan los colores y la letra de Mi Consultorio (`assets/panel.css`). Solo estilo y solo en pantalla: ningún botón cambió de lugar ni de nombre, la letra no se achicó y lo impreso queda igual. Ámbar sigue siendo sobreturno.
- /pacientes en el celular: el resumen de "Datos del paciente" ya no queda aplastado.
- /admin → Para hacer: pestaña "Les toca volver y no tienen turno", con el WhatsApp escrito para mandar a mano (`lib/tocaVolver.js`).

## 2026-12-28 (14) — La app revisada con las 499 fichas reales
- Se armó la app de cada paciente con sus datos y se corrigió lo que se leía mal. Cuándo volver (`proximoControl`): ortodoncia colocada antes del sistema cuenta como en curso; tratamiento sin terminar, 15 días; cuenta también el último turno al que vino. Un "posible" o una impresión no figuran como trabajo hecho. Dos turnos pegados son una sola visita (y un solo aviso). Motivos de la agenda en palabras claras. Las notas junto al nombre no se muestran.
- /admin → App de pacientes: ver Mi Consultorio como la ve cualquier paciente. Solo con la clave de admin y solo lectura (`verComo` en `lib/cuentas.js`); queda registrado en Actividad.
- /pacientes, asistente de visita: después del pago ofrece anotar algo para el próximo turno. Es opcional. Esa nota decide cuándo le toca volver al paciente; el texto no se le muestra.
- App: al sacar un turno con más de una persona en la cuenta se elige para quién es. "Agregar a un hijo u otra persona". Botón para mandarse una notificación de prueba (Cuenta → Recordatorios activados).
- /datosqr con la estética de Mi Consultorio (solo estilo).

## 2026-12-28 (13) — Métricas de uso y fecha para volver
- /admin → Dashboard: usuarios activos de Mi Consultorio (hoy, 7 y 30 días), quién agenda los turnos (Ayelén, web, Lucía o la cuenta, con la lista) y los temas que más se le preguntan a Lucía. De las preguntas se guarda el tema, nunca el texto (`supabase/uso_app.sql`, `lib/usoApp.js`).
- Lucía en la app siempre da una fecha para volver: la del control o ajuste que toca, o el primer lugar libre. El botón abre /turnos buscando desde esa fecha. Las reglas de la agenda no cambian.

## 2026-12-28 (12) — Inicio de la app y fichas con DNI de relleno
- App: arriba dice "Mi Consultorio" con la marca y la foto; el próximo turno es la única tarjeta de color, igual que el ticket al reservar.
- Fichas y turnos: una sola regla para /gestion, /admin, /pacientes y la app (`armarResolver` en `lib/vinculosFicha.js`): asignado a mano a ese turno → DNI exacto → asignado a mano a esa persona → sin DNI, nombre completo + celular. Con duda no se adivina.
- Un DNI de relleno (22222222, 11111111…) cuenta como "sin DNI": ya no une a personas distintas.
- El registro central sigue a la ficha al crearla, editarla o fusionarla. Con un celular familiar, editar al hijo ya no toca la fila del padre; si la ficha rechaza un DNI ajeno, no cambia nada.
- /gestion: la ficha va al turno elegido aunque la lista se refresque o se abra otro; si se crea la ficha y falla la asignación, queda elegida para reintentar sin crear otra. Un día que tarda en cargar no pisa al que se está mirando.
- /pacientes: "Pacientes de hoy" muestra la misma ficha que /gestion.
- App: un dato borrado por el consultorio no vuelve solo desde la cuenta. Los turnos sin DNI se muestran solo con nombre completo exacto y mismo celular.

## 2026-12-28 (11) — Auditoría antes de abrir
- Seguridad: el celular escrito en un turno web con la identidad en duda ya no prueba que alguien sea el paciente de ese DNI (`celularConfiable`). Para crear la cuenta desde ese turno hay que confirmar el celular que tiene el consultorio, o esperar el Sí en /gestion.
- Turnos: si se corta la conexión al reservar, el reintento devuelve el mismo turno (antes podía duplicarlo). Una falla de la agenda ya no se muestra como "turno cancelado".
- Feriados con límite de tiempo y lista de respaldo; Lucía sabe que el 24, 25 y 31/12 y el 1/1 no se atiende.
- App: una urgencia siempre muestra el botón a Franco, aunque falle la IA. Los turnos dados sin DNI aparecen si coinciden celular completo y nombre. El hijo se suma antes de instalar la app. Los datos completados pasan a la ficha aunque la cree el consultorio (solo en campos vacíos).
- Cartel "Activá las notificaciones" al abrir la app, antes de que pregunte el celular.
- Página principal: sección "El consultorio, en tu celular" debajo de la portada y "Mi cuenta" en el menú. `/cuenta/#crear` abre directo la creación.
- Al reservar ya no se abre sola la ventana para guardar: la misma pantalla dice "Falta guardarlo" y, sin cuenta, ofrece crearla. Si va a sacar otro sin guardar el primero, se le recuerda.
- App: la barra de abajo es una isla de vidrio flotante, con una pastilla que corre a la sección elegida.
- /gestion: "＋ Ficha" recuerda el turno y no su lugar en la lista (un refresco podía asignar la ficha a otro). Un cartel por vez. El resumen no espera a la lista de cuentas. "Agregar DNI/teléfono" de Tareas vuelve a abrir.
- /pacientes: con pesos y dólares, el saldo no se encima y la deuda se muestra por moneda.

## 2026-12-28 (10) — Cuenta para cualquiera, ficha automática, recordatorios y Lucía personal
- Alta con la foto del DNI, sea o no paciente (`supabase/cuentas_abiertas.sql`). Si ya es paciente y no tiene el celular de la ficha, entra y saca turnos pero no ve su historia hasta que se aprueba en /gestion ("¿Es Fulano?").
- Bienvenida al crear la cuenta y tarjeta "Completá tus datos". Sin ficha, los datos quedan en la cuenta y pasan a la ficha.
- La ficha se crea sola cuando alguien con cuenta saca un turno (antes se busca por todos los medios que no exista; si hay alguien parecido, lo resuelve el consultorio).
- Recordatorios al celular (`lib/avisos.js`, `cuenta/sw.js`, `supabase/avisos.sql` y `avisos_reloj.sql`): el día antes para confirmar o cambiar, y unas dos horas antes. El texto nunca dice el tratamiento.
- Lucía dentro de la cuenta conoce la historia del paciente (`lib/asistentePersonal.js`). Usa la API de Claude con topes: 30 preguntas por día por cuenta y 3000 por mes en total. Sin DNI, contacto ni plata; no se guarda.
- Nombre y apellido van siempre en campos separados: Mis datos y la relectura de datos al sacar turno (web y Lucía).

## 2026-12-28 (9) — Datos mal escritos, cuenta después del turno y más funciones en la app
- Turnos (web y Lucía): si el DNI o el nombre coinciden pero el celular no, se relee el celular; a quien no está en la base se le muestran nombre, DNI y celular para que los corrija antes de seguir. Mismo nombre, mismo celular y un solo número del DNI distinto = es la persona de la ficha. Nunca se dice qué dato se esperaba. Hermanos (Martín/Martina, DNI seguidos) no se unen.
- Correos: `assets/correo.js` sugiere el correcto (gmial → gmail) en /cuenta, /gestion y /pacientes. Se puede entrar a la cuenta con DNI y cambiar el correo (`supabase/cuentas_correo.sql`).
- Al crear la cuenta, si el DNI del turno tenía un número mal, vale el del documento y se corrige el turno.
- /gestion: "＋ Ficha" propone primero las fichas parecidas y avisa si el DNI escrito difiere en un número del de un paciente con ese nombre (`assets/parecidos.js`).
- Después de sacar el turno aparece la tarjeta "Creá tu cuenta" (web y Lucía).
- Contraseña nueva: se escribe dos veces y cada campo tiene un ojito para verla.
- App: confirmar asistencia, resumen de la ortodoncia, horarios del consultorio. Sin el difuminado de iOS arriba.

## 2026-12-28 (8) — La cuenta del paciente es una aplicación
- "Mi Consultorio" (`cuenta/app.webmanifest`, íconos en `assets/app/`): en el celular la cuenta solo se usa desde la pantalla de inicio. Desde el navegador, `cuenta/instalar.js` muestra los pasos según el teléfono y el navegador, y no se puede cerrar. En la compu sigue abriendo normal. Sacar turnos no lo pide.
- /gestion: los turnos que sacó el paciente solo llevan la marca "Online" (o "Online · Lucía") y muestran lo que contó.

## 2026-12-28 (7) — Logo, volver al inicio y recetas
- Logo un 10 % más grande en /turnos, /turno, /cuenta y /mis-datos (la letra queda igual); flecha para volver a la home en /turnos, /turno y la entrada de /cuenta.
- /turnos en computadora vuelve a los tamaños de la versión anterior (barra lateral de 340 px, pregunta de 30 px, pasos con círculos). El celular sigue compacto.
- La entrada de /cuenta en computadora muestra la fachada del consultorio, no el retrato (ese va solo en "Conocé al odontólogo").
- El paciente ya no ve recetas en su cuenta: fuera de la pantalla y de la API. El panel interno no cambia.

## 2026-12-28 (6) — Teclado del celular
- Al escribir, el encabezado y la pregunta quedan siempre a la vista: en /turnos el campo va pegado a la pregunta; Lucía y las hojas de /cuenta suben con el teclado (`assets/teclado.js`) con la misma curva. En /cuenta y /mis-datos la barra de arriba queda fija.

## 2026-12-28 (5) — Turno online en la home, y nombre y apellido por separado
- Home: arriba, "Sacar turno online" como botón principal junto a WhatsApp y menos texto. El resto queda igual.
- Turnos: el nombre se pide en dos casilleros (/turnos) o dos mensajes (Lucía). El turno guarda "Nombre:" y "Apellido:" y /gestion los usa al crear la ficha.

## 2026-12-28 (4) — Paciente nuevo se detecta solo y pantallas minimalistas
- Se fue el botón "Soy paciente nuevo". `lib/reconocerPaciente.js` busca por DNI (con un número mal o cambiado de lugar), nombre como suena o incompleto y celular; solo si nadie coincide queda como nuevo. Si se parece a alguien, se le pide revisar su DNI sin decirle por qué, y en la actividad de /admin queda a qué ficha se parece.
- /cuenta, /turnos, /turno, /mis-datos y Lucía: todo más chico, menos elementos y filas agrupadas.
- Páginas internas: el menú ya no ensancha la página en celular.

## 2026-12-28 (3) — Rediseño de las pantallas del paciente
- Sistema visual propio (`assets/paciente.css`, `assets/iconos.js`): letra del sistema, tarjetas blancas, azul marino para la acción y dorado solo para avisos. Lo usan /cuenta, /turnos, /turno y /mis-datos; Lucía lleva los mismos valores aislados en `asistente.css`.
- Foto de perfil por persona en /cuenta (`lib/fotoPerfil.js`, bucket privado); se ve en la lista y en la ficha de /pacientes.
- Guardar turno: ticket, calendario según el teléfono, imagen y link. Mi boca: tocar un diente muestra qué se hizo.

## 2026-12-28 (2) — Lucía: guardar turno y respuestas de la gente
- "Guardar mi turno" abría la ventana detrás del chat; ahora queda adelante.
- Entiende "sisi", "yess", "ajá", "nono", 👍 y parecidos. Si no entiende un sí o no, vuelve a preguntar en vez de dejarle la respuesta a la IA, y nunca da por hecho un turno que todavía no se sacó.

## 2026-12-28 — La ficha asignada a un turno queda para siempre
- Antes, al recargar /gestion se volvía a deducir por nombre + teléfono y se podía perder (y además se pisaba el nombre en el registro). Ahora la asignación a mano se guarda en `consultorio.vinculos_ficha` (`lib/vinculosFicha.js`, `supabase/vinculos_ficha.sql`): vale para ese turno y para los próximos de la misma persona, y sobrevive a la fusión de fichas.

## 2026-12-27 (4) — Cuenta del paciente (/cuenta)
- Alta con el link del turno, o DNI + últimos 4 del celular; en los dos casos, foto del DNI leída con la API de Claude (`lib/lectorDni.js`). La foto no se guarda. Tope mensual de 400 lecturas.
- Adentro: próximos y anteriores, sacar/cambiar/cancelar, "Mi boca" (`lib/bocaPaciente.js`, filtrado en el servidor: nunca plata), recetas, datos personales y familia con selector de personas.
- Lo pendiente se ve solo si se tilda "El paciente ve lo pendiente en su cuenta" en el odontograma de la ficha.
- `lib/cuentas.js` atiende `/api/cuenta` desde `api/disponibilidad.js` (tope de 12 funciones). Recuperar contraseña por Resend (`lib/correo.js`, `RESEND_API_KEY`).
- Base: `supabase/cuentas_pacientes.sql` (aplicar ANTES de publicar).
- Al sacar un turno se abre "Último paso: guardá tu turno", con opción de guardarlo como imagen.
- Con la reserva online pausada, /cuenta funciona igual, pero sacar, cambiar o cancelar pasa a WhatsApp y ninguna página la enlaza todavía.

## 2026-12-27 (4) — Atajo "Guardar receta" y títulos

- `accion=receta-subir-original` (en `api/gestion/pacientes.js`, sin archivo nuevo): recibe el PDF de la receta emitida (Receto, MisRx…), lo lee con el OCR existente, encuentra la ficha por DNI (o nombre si hay una sola coincidencia) y guarda el PDF **tal cual** en Recetas. Exige `x-gestion-key`. Si no encuentra una única ficha, no guarda y lo explica.
- Ficha: "De un vistazo" (Última vez / Falta en chips cortos), títulos más grandes, botón + en Cargar visita.

## 2026-12-27 (3) — Ficha más ordenada y /admin con insights

- Ficha: barra de encabezado (volver, nombre, Obra social/Fotos/Recetas), fila con Para este turno, Tratamientos y Saldo; datos del paciente plegados; Movimientos y odontograma lado a lado; columnas de plata alineadas a la derecha; en celular los movimientos son tarjetas. Mismo flujo de uso que antes.
- /admin: "Resumen del consultorio" (6 KPIs con variación contra el mes anterior y mini-gráfico), "Para hacer: a quién llamar" (ortodoncia que dejó de venir, conductos sin terminar, pendientes, no volvieron), precio real por trabajo, ortodoncia, cobranza, días de más trabajo y frecuencia de visitas. Grilla de 2 columnas. Datos de `insights()` en `lib/estadisticasTratamientos.js`.
- /admin: el mes actual de ingresos se calcula en hora Argentina (antes usaba la del dispositivo). Arreglado el desborde horizontal en celular.

## 2026-12-03 — Caída de fichas por clave de Supabase
- Supabase empezó a rechazar las claves sb_secret_ (401 PGRST303) a las 14:25; se volvió a la clave legacy service_role.
- Nuevo: clave de respaldo automática (lib/guardiaSupabase.js) y avisos a Gestión24 + Telegram (lib/avisoVonn.js, también desde lib/alertas.js).
- Se revirtió el PR #121 (sacar el Bearer con sb_ no resolvía nada).

# Changelog


## 2026-12-27 — Turnos online conversando (/turnos y Lucía)
- `lib/motorTurnos.js`: reglas de Ayelén (franjas por tratamiento, sobreturnos con tope 2/día y 5/semana, sin 24/25/31-12, sin días cercanos vacíos, ajuste cada 4 semanas, aviso mínimo de 2 h). Puro y con pruebas.
- `lib/charlaTurnos.js`: la conversación, una sola para /turnos (botones) y Lucía (charla libre). `lib/turnosOnline.js` la conecta con la agenda; el estado viaja cifrado.
- `api/reservar.js`: `accion: 'charla'` reemplaza la creación directa. Nuevo `opciones-mover`; mover y cancelar desde el link hasta 1 hora antes; `?codigo=X&ics=1` para el calendario del iPhone.
- `api/asistente.js`: Lucía saca turnos. DNI, celular y nombre NUNCA se mandan a la IA (`lib/ia.js`).
- El interruptor de /admin → Reserva online sigue mandando: pausada, todo queda como antes.
- Vista previa de Vercel: lee la agenda real pero no escribe nada (`esPrueba()`). En la web publicada, `/turnos/?prueba=1` y `/lucia/?prueba=1` hacen lo mismo, solo en una pestaña con el panel abierto.

## 2026-12-27 (2) — Ficha a todo el ancho, motivos en ítems, corrección del odontograma y arreglos de QA
- Ficha: el resumen del día se oculta al ver una ficha; Datos del paciente arriba (plegable con resumen); Movimientos a todo el ancho con el odontograma al costado (≥1200px).
- Motivo como lista de ítems (trabajo + piezas + caras/arcada); texto limpio y original en "ver texto". Montos en cero se muestran vacíos.
- Botón flotante "Cargar visita" con ícono y texto.
- Odontograma editable por texto o voz con IA (`interpretar-odontograma`, `odontograma-agregar`, `odontograma-quitar`; `lib/interpreteOdontograma.js`; se guarda en `ficha.odontograma`, no toca Movimientos ni saldos).
- QA con 6 agentes: mesial/distal corregido, apertura ≠ conducto terminado, piezas pegadas (434241), arcos 17x25/19x25, días/fechas/medidas de conducto no son piezas, "luego/después/falta" = pendiente, piezas por trabajo (no todas a todos), IDs SVG únicos en la vista ampliada, leyenda con ortodoncia, foco y scroll en el modal, dictado se corta al cambiar de vista o al tipear, validación del servidor en visita-guardar (fecha, montos, forma de pago), nombre/DNI para ocultar se toman de la ficha guardada, teléfonos y mails ocultos antes de la IA, límite de pedidos a la IA y avisos de falla sin repetir.

## 2026-12-27 — Movimientos en limpio, odontograma, estadísticas y carga solo con IA
- `assets/limpieza.js`: pasa en limpio y categoriza cada movimiento escrito a mano (abreviaturas, piezas FDI, caras, próximo turno, pagos, planes). Probado contra los 1.666 movimientos reales (paridad con el análisis en Python). El texto original NO se modifica: se ve con "original".
- Tabla de Movimientos: texto limpio + etiquetas de categoría + próximo turno.
- `assets/odontograma.js` + `assets/odontograma-graficos.js` (generado desde `assets/odontograma-svg/`, diseño del consultorio): odontograma vertical (superior arriba, inferior abajo), 27 marcas (caras, conducto, perno, corona, extracción, puente, contención, ortodoncia, problemas), hecho/pendiente, permanentes/de leche, capa de ortodoncia, historia por pieza, leyenda solo con lo presente. Colores en `COLORES` (marino = hecho, rojo = pendiente, dorado = ortodoncia; a confirmar con el odontólogo).
- Ubicación: a la derecha de Movimientos en pantallas ≥1640px; en la columna izquierda bajo los datos entre 1200 y 1639px; debajo en celular.
- Carga manual oculta: se carga con el chat "+" (también pagos solos). "Cargarlo a mano" aparece solo si la IA falla, tras 4 preguntas o si no hay cotización del dólar.
- /admin: tarjeta "Qué se hace en el consultorio" (`recurso=tratamientos`, `lib/estadisticasTratamientos.js`): lo que más se hace, por mes, cobrado por área (pesos y dólares aparte), piezas más trabajadas, ortodoncia activa y pacientes con algo pendiente que hace +45 días no vienen.
- Respaldo previo de todas las fichas en Supabase: `consultorio.respaldo_fichas_20261227` (no se escribió nada en las fichas).

## 2026-12-27 — Chat de visita: cancelar, dictado por voz y recuadro "Para este turno"
- Dictado más robusto: cartel rojo "Escuchando… hablá ahora / Te escucho…" con botón Parar y la caja marcada; se reinicia solo cuando el navegador corta (Safari frase por frase) y avisa por qué no anda (permiso, sin micrófono, sin internet, no escuchó nada).
- Chat "¿Qué se hizo hoy?": botón Cancelar en el resumen (no guarda nada) y micrófono para dictar (Web Speech API, es-AR; se oculta si el navegador no lo soporta).
- La IA anota varias cosas hechas en la misma pieza como trabajos separados.
- Ficha: recuadro "Para este turno" arriba de Tratamientos: cuándo vino por última vez, qué se hizo y qué quedó para hacer (campo proximoTurno o lo escrito después de "p.t"). Sin montos ni pagos (`Tratamientos.ultimaVisita`/`sinPlata`).

## 2026-11-26 — /pacientes: el cuadro de confirmar "Borrar foto" quedaba tapado por el visor
- `#confirm-overlay` pasa a `z-index: 1000` (antes 998, el visor de fotos era 999) y el aviso (toast) a 1001. Test nuevo que cuida el orden de capas (105 tests en verde).

## 2026-11-26 — /pacientes manda la clave en fotos y recetas (rama `seguridad/pacientes-manda-clave`)
- `/pacientes` envía `x-gestion-key` (header, nunca en la URL) en fotos y recetas: listar, ver, subir, borrar, procesar y guardar. Las miniaturas y el visor cargan por fetch + blob. Con `MOBILE_REQUIERE_CLAVE` apagada no cambia nada para el consultorio; es el paso previo a prenderla.
- Test nuevo `tests/pacientesClaveMovil.test.js` (104 tests en verde).
- Pendiente antes de prender la variable: Fausto carga la clave en cada celular (`/mobilephotouploaderodfrancovinzon/`) y recién ahí `MOBILE_REQUIERE_CLAVE=1` en Vercel.

## 2026-11-26 — Clave móvil opcional (rama `seguridad/mobile-con-clave`, sin merge ni deploy manual)
- `mobileRequiereClave()` exige exactamente `MOBILE_REQUIERE_CLAVE=1`. Apagado/sin definir conserva el comportamiento previo. Encendido protege GET `hoy-publico`, `buscar-publico`, `fotos`, `foto-imagen`, `recetas`, `receta-pdf`, `receta-proceso` y POST `subir-foto`, `eliminar-foto`, `receta-procesar-pdf`, `receta-guardar`. Reutiliza `claveValida` (GESTION_KEY o ADMIN_KEY), con precedencia header `x-gestion-key`, query `key`, body `key`; un header presente pero inválido no permite fallback. Rechazo 401 `{error:'unauthorized'}` antes de cualquier acceso externo. Con protección activa las respuestas no se cachean.
- Las dos páginas móviles comparten `mobile-auth.js` y `mobile-auth.css`: clave `mobile_key` en localStorage con try/catch y respaldo en memoria, header en todos los fetch, un único diálogo ante 401 simultáneos y reintento de la misma petición después de ingresarla. No reintenta fallos de red/500. Botón «Clave de acceso» para preparar cada celular antes de encender el interruptor.
- Miniaturas y visor usan fetch autenticado + blob URL; liberan las URLs al reemplazar/cerrar/cambiar paciente/salir y descartan cargas anteriores. El PDF compartido también libera su blob. Nunca se agrega la clave a URLs.
- Se quita el Disallow de la ruta móvil; ambas páginas ya tenían noindex/nofollow y lo conservan. `vercel.json` agrega X-Robots-Tag para toda la ruta sin alterar crons, rewrites, redirects ni funciones. `sitemap.xml` no incluye la ruta. Continúan 12 archivos en api/.
- Pruebas: `tests/mobileClave.test.js` ejecuta el handler real con Google/fetch simulados (11 rutas, interruptor apagado/encendido, ambas claves, precedencia y ausencia de I/O al rechazar). `tests/mobileFrontend.test.js` cubre almacenamiento bloqueado, reintentos, concurrencia, cancelación y ciclo de blobs. Suite completa: 193 tests en verde, con red real bloqueada durante la verificación; sin datos reales, .env ni cambios de base de datos.
- **Compatibilidad pendiente antes de activar:** `/pacientes/index.html` también consume fotos/recetas sin enviar clave (incluye img src directos). Con el interruptor encendido esas operaciones recibirán 401. Se dejó intacto por alcance explícito; no activar sin resolver esa dependencia por separado. Los links de fotos compartidos sin archivo también requerirán clave al abrirse.
- **Pendiente: Fausto carga la clave en cada celular y después activa MOBILE_REQUIERE_CLAVE=1 en Vercel**, una vez resuelta la compatibilidad anterior. Guardar la clave con el interruptor apagado no valida que sea correcta; comprobar el flujo en un entorno controlado antes de activarlo.

### Accesos adicionales observados (revisión estática, no modificados)
- `POST /api/gestion/pacientes`, `accion=receta-recibir-shortcut`: **no autentica al remitente** (sin clave, token ni firma de solicitud). Valida que llegue un PDF/base64, hace OCR y genera `crypto.randomBytes(5).toString('hex')` (10 caracteres, 40 bits) como código del borrador. Ese código sirve para localizar el borrador, no autentica el POST. El TTL previsto es 48 h (Supabase lo valida al leer; Drive limpia oportunistamente al crear otro). Queda expresamente fuera del interruptor; la página abierta por el Atajo sí pasa por el nuevo login.
- `/api/reservar`: creación pública; `obtener`, `mover`, `cancelar`, `confirmar` se autorizan por posesión del eventId; GET con `codigo` resuelve el link corto y con `confirmar` puede confirmar el turno. `buscar-email` devuelve el email si coinciden DNI y teléfono, sin clave de gestión.
- `/api/disponibilidad`: mes, día, estado de reservas y lista de obras sociales son públicos.
- `/api/asistente`: GET diagnóstico público (consulta proveedores y devuelve modelo/base/estado/errores); POST chat sin clave, con límite por IP y control de Origin cuando viene presente.
- `pacientes`: `autoficha`/`autoficha-guardar` no usan clave de gestión pero sí token firmado por ficha; OAuth callback usa `state` igual a GESTION_KEY; crons y diagnóstico-consolidados usan Bearer CRON_SECRET. **Borde observado en OAuth:** si faltaran tanto GESTION_KEY como state, la comparación directa actual no rechazaría por sí sola. No se verificó configuración real. Los modos de sync exigen ADMIN_KEY; datos-ficha/datos-guardar/autoficha-token exigen clave válida.

## 2026-11-06 — Campañas v2: edición, varias inversiones, motivos, casos resueltos a mano y resumen exportable (rama `campanas-v2`, sin publicar)
- **Edición** (`recurso=campanas`, `accion=editar`): nombre, fecha de inicio y de cierre (también en campañas ya finalizadas; cierre vacío = reabrirla) e inversiones. **Archivar/desarchivar** (sale de la vista, se conserva en "Campañas archivadas") y **eliminar** (con confirmación). Las campañas viejas con un solo número `inversion` se leen como una inversión y se normalizan al editarlas.
- **Varias inversiones por campaña** (`inversiones: [{concepto, monto}]`, ej. "Búsqueda $42.972" + "Display $49.924"): se suman y el **costo por paciente nuevo usa el total** (pauta real). Montos en formato argentino (`50.000`, `49.924,50`).
- **Turnos por motivo** (`metricas.porMotivo`, solo cantidades): para los turnos creados en el período, desglose por categoría separando pacientes nuevos y recurrentes. `motivo` es texto libre, así que `categorizarMotivo()` agrupa: Alineadores → tratamientos de "Listas desplegables" (gana la coincidencia más larga) → Consulta → Otros; sin motivo va aparte ("Sin motivo"). Qué hay dentro de "Otros" se ve solo en el desplegable de nombres (`?detalle=1`).
- **Resolver casos a mano**: cada caso dudoso y cada "con ficha de antigüedad no confirmable" tiene un selector *nuevo / recurrente / descartar*. La decisión se guarda en la config (`campanasDecisiones`, mismo mecanismo que las campañas) con una **clave hash** por persona (`clavePersona()`: sha256 del DNI o teléfono+nombre — nunca datos en claro), vale en cualquier campaña y se puede cambiar o deshacer. Los totales se recalculan con la decisión; "descartar" saca a la persona de todos los totales. Una decisión sobre un caso que no es dudoso se ignora (no pisa la regla automática). Los dudosos ahora se agrupan **por persona** (con cantidad de turnos), no por turno.
- **Exportar resumen** (`recurso=export-campana&id=...&formato=csv|pdf`): totales, inversiones, costo por paciente nuevo, desglose por motivo, casos resueltos/sin resolver y avisos. Sin nombres de pacientes. Reusa `lib/pdfExport.js` (`generarPdfTabla`).
- Todo dentro de `api/gestion/admin.js` + `lib/campanasAnalisis.js` (sigue 12/12 en `api/`). 33 tests de campañas (`tests/campanasAnalisis.test.js`, `tests/campanasHandler.test.js`) con datos inventados; la pantalla se probó con jsdom (editar, quitar inversión, resolver casos, nombres, exportar, archivar, eliminar).

## 2026-11-06 — Campañas en /admin: conteo de personas nuevas por fecha de creación del turno (rama `campanas-fase1`, sin publicar)
- Sección **Campañas** en `/admin` (`recurso=campanas`, GET/POST con `ADMIN_KEY`): "Iniciar campaña" (nombre, fecha de inicio por defecto hoy, inversión opcional en pesos) y "Finalizar campaña". Se guardan con `getConfig/setConfig` (clave `campanas`; Supabase, o la hoja de config si no está sellada): sin servicios nuevos ni costos.
- Por campaña: turnos creados, personas distintas, nuevas vs. recurrentes, nuevas por día vs. los 30 días previos al inicio y costo por paciente nuevo (si se cargó la inversión). Por defecto solo totales; los nombres salen recién al abrir el desplegable (`?detalle=1`). Nada de datos de pacientes en logs ni en el repo.
- `recurso=campana-analisis&desde=YYYY-MM-DD&hasta=YYYY-MM-DD` (solo lectura) para consultar cualquier rango, p. ej. el 1/11–5/11.
- `lib/campanasAnalisis.js` (lógica pura, probada con datos inventados en `tests/campanasAnalisis.test.js` y `tests/campanasHandler.test.js`): se cuenta por fecha de **creación** del turno, no la del turno; hora Argentina UTC-3 con `Intl`. Identidad con la regla estricta de `lib/identidadTurno.js` (DNI idéntico, o sin DNI mismo nombre + teléfono; el teléfono solo nunca alcanza). Los dudosos (DNI de prueba como 22222222, mismo teléfono con DNI distintos, mismo nombre con DNI distinto, turno sin DNI ni teléfono) **no se cuentan**: van en una lista aparte.
- Una **ficha no prueba que la persona ya era paciente** (puede crearse en el primer turno del propio período): solo cuenta como anterior si tiene última visita previa; si no, queda en `conFichaSinFechaClara` para que decida Fausto. Lo que no se puede determinar (agenda en Supabase sin columna de creación —se informan las columnas disponibles—, turnos sin fecha, fecha de creación que parece de una migración, turnos cancelados que la lectura no trae) sale en `noDeterminable`, nunca estimado.
- Sin archivos nuevos bajo `api/` (sigue 12/12): todo dentro de `api/gestion/admin.js`.
- **Fecha de creación con la agenda en Supabase**: `consultorio.turnos` no guarda cuándo se creó cada turno, así que `leerRegistrosAgenda()` usa el registro de actividad (`turno_creado`/`sobreturno_creado`, detalle "Nombre — AAAA-MM-DD HH:MM") y lo une con la agenda por nombre + fecha + hora para recuperar DNI y teléfono (`unirAgendaConActividad()`). Un turno sin alta en el registro cuenta como turno previo solo si su fecha ya pasó; si es posterior al inicio del período se informa en `noDeterminable`, nunca se estima. Si el registro empieza después del inicio del período, también se avisa. Si algún día la tabla suma una columna de creación (`created_at`, `creado_en`, ...), se usa esa directamente.

## 2026-10-24 — Tramo 9: config/actividad/alertas sin Google y respaldo diario propio (con SUPABASE_WRITES_PRIMARY=1)
- `lib/adminConfig.js`: configuración, actividad y alertas usan solo Supabase (RPC existentes), sin tocar la planilla de Google.
- `lib/respaldoSupabase.js` + RPC `consultorio_exportar_respaldo`: el cron diario sube un `YYYY-MM-DD.json.gz` (pacientes con ficha completa, turnos, bloqueos, consolidados, configuración, archivos) al bucket privado `respaldos` y conserva los últimos 14. Fallo = alerta por mail, no rompe el healthcheck.

## 2026-10-24 — Tramo 8: consolidado, asistencia y confirmación automática sin Google
- Tabla `consultorio.consolidados` (importada de la copia del consolidado: 384 filas) con RPC `consultorio_consolidados_*`; con `SUPABASE_WRITES_PRIMARY=1` el consolidado (email, asistencia, visitas) y el recálculo de asistencia viven en Supabase. El cron `healthcheck` pasa a recalcular asistencia y chequear Supabase (`consultorio_tramo8_health`) sin tocar Drive/Calendar/Sheets. Con `SUPABASE_AGENDA_PRIMARY=1`, la confirmación automática por movimiento lee/confirma turnos en Supabase (Calendar solo como espejo).
- `consultorio_sync_ficha` ya no pisa fichas con ediciones en Supabase (`ficha_version>0`); `saldo_ars` se recalcula por trigger desde `ficha_json`.

## 2026-10-24 — Tramo 7: agenda propia en Supabase (bandera `SUPABASE_AGENDA_PRIMARY=1`, apagada)
- `lib/agendaSupabase.js` + RPC `consultorio_agenda_*` (`supabase/agenda_primaria.sql`): disponibilidad, agenda del día, reservas, cambios, cancelación, confirmación y bloqueos salen/entran en `consultorio.turnos`/`bloqueos` con chequeo atómico de solapamiento (advisory lock). Activo = `estado<>'cancelado' and en_origen is not false`. Calendar queda como espejo de salida opcional (`AGENDA_ESPEJAR_CALENDAR=0` lo apaga). Con la bandera, la sincronización Calendar->Supabase (`sincronizarTurnosVentana`) se omite. Lecturas caen a Calendar si Supabase falla; escrituras nunca. Apagada = igual que antes. Falta aplicar el SQL antes de encender la bandera.

## 2026-10-24 — Tramo 6: recetas y borradores en Supabase (con SUPABASE_WRITES_PRIMARY=1)
- `lib/recetasSupabase.js`: las recetas nuevas se guardan en Supabase Storage (bucket privado `recetas`) con metadatos en `consultorio.archivos_paciente` vía RPC (`consultorio_registrar_receta`, `consultorio_listar_recetas`, `consultorio_leer_receta`); los borradores del Atajo también viven en Storage (vencen a las 48 h al leerse). Rechazo claro de Storage -> Drive; timeout dudoso -> error sin segunda escritura. Fotos siguen en Drive. Pendiente: el OCR de MisRX aún pasa un instante por Drive; la lista con la bandera muestra solo recetas ya copiadas a Supabase.

## 2026-10-24 — Tramo 5: fusión de fichas en Supabase (con SUPABASE_WRITES_PRIMARY=1)
- RPC `consultorio_fusionar_fichas(destino, origen, ficha, versiones)`: aplica atómicamente la ficha fusionada (calculada por `fusionarFichas` en `lib/fichaMotor.js`, con filas renumeradas y saldos recalculados) y marca el origen con `pacientes.eliminado_at`. Buscadores, listados, exportes y escaneo excluyen fichas eliminadas. Conflicto de versión reintenta; timeout = 503 sin tocar Google. Config/actividad/alertas ya tenían RPC propias (sin cambios).

## 2026-10-24 — Tramo 4: exportes y métricas de /admin desde Supabase (con SUPABASE_READS=1)
- RPC `consultorio_admin_pacientes_fichas` (id = ficha_sheet_id). `lib/adminSupabase.js` adapta `ficha_json` para exportes CSV/completo, métricas, deuda y perfil; si la RPC falla o viene vacía, sigue el camino Google. La asistencia sigue usando Calendar hasta completar el backfill de `consultorio.turnos` (`atribuirTurnosPasadosSupabase` queda lista, sin usar). El consolidado (email/asistencia) sigue en Google: no existe aún tabla en Supabase.

## 2026-10-24 — Tramo 3: crear paciente y contacto en Supabase (con la bandera encendida)
- RPC `consultorio_crear_ficha`; `lib/crearFichaSupabase.js` crea la ficha (id `sb-<uuid>`, nunca va a Drive/Sheets) y `lib/actualizarContactoSupabase.js` guarda teléfono/DNI. `agregar-telefono.js`, `agregar-dni.js` y el alta de `pacientes.js` escriben en Supabase; fusionar fichas `sb-` se rechaza por ahora. Bandera apagada = igual que antes.

## 2026-10-24 — Tramo 2: buscadores y listados desde Supabase (con la bandera encendida)
- RPC nuevas `consultorio_buscar_pacientes` y `consultorio_listar_pacientes`; `lib/busquedaSupabase.js`. Autocompletado de pacientes (`buscar.js`), `listar`, `buscarPublico` y `hoyPublico` (cruce de turnos por nombre o DNI) leen de `consultorio.pacientes` y caen a Drive/consolidado solo si Supabase no devuelve nada. El listado completo de /gestion sigue en el consolidado (asistencia y email aún no están en Supabase).
- Monitoreo por RPC `consultorio_monitoreo` (el schema `consultorio` no se consulta por REST directo).

## 2026-10-24 — Tramo 1: lecturas desde Supabase (con la bandera encendida)
- `lib/fichaDesdeSupabase.js`: lee la ficha (y sus movimientos) desde Supabase. Lo usan la confirmación de turnos por movimiento, los PDF de ficha y estado de cuenta, y el monitoreo (que cuenta fichas/movimientos en Supabase en vez de listar Drive). Sin ficha en Supabase o con la bandera apagada, sigue el camino Google.

## 2026-10-24 — Etapa A: las fichas se guardan en Supabase (bandera apagada)
- Con `SUPABASE_WRITES_PRIMARY=1`, las 9 acciones de ficha de `api/gestion/pacientes.js` (campo, movimientos, prestaciones) se aplican con `fichaMotor` y se guardan en Supabase con control de versión; ya no se escribe en Sheets. Conflicto/timeout dudoso -> 503 sin tocar Google; ficha sin snapshot -> camino Google de siempre. Apagada = comportamiento idéntico al anterior.
- Lectura: con la bandera, `ficha_version > 0` es autoritativa (no se compara con Drive).
- El motor asigna `fila` propia consecutiva a movimientos y prestaciones nuevos (antes la daba Sheets); evita filas nulas/duplicadas en `movimientos`.
- Pendiente de esta etapa: crear paciente, fusionar, completar teléfono, exports y listados que aún leen Sheets.

## 2026-10-24 — Base de la escritura primaria en Supabase (sin efecto todavía)
- Supabase: columna `pacientes.ficha_version`, tabla `ficha_outbox` (cola para espejar a Google) y RPC `consultorio_aplicar_ficha` (compare-and-swap por versión). `consultorio_leer_ficha` ahora devuelve `ficha_version`.
- `lib/escrituraPrimaria.js` (nuevo, NO conectado a ningún endpoint): aplica una acción con `fichaMotor` y la guarda con control de versión; reintenta ante conflicto, nunca a ciegas ante timeout. Bandera `SUPABASE_WRITES_PRIMARY=1` (apagada). Plan completo: `_codex_out/plan-escrituras-supabase.md` (no versionado).
- Sombra: el comparador ignora `anulado:false` y ceros a la izquierda del código; el texto de anulación ya no duplica el `$`.

## 2026-10-19 — Sugerencias de fichas por nombre y DNI en /admin
- En "Pacientes sin ficha asignada", mostrar hasta tres fichas candidatas ordenadas por DNI exacto, nombre exacto y parecido del nombre.
- Indicar por qué aparece cada sugerencia y abrir el selector con esa ficha preseleccionada; la asignación sigue requiriendo confirmación.
- Un nombre exacto con DNI distinto queda visible para revisión, pero fuera de la asignación en lote. Las coincidencias difusas también requieren selección manual.

## 2026-10-19 — Selector de fichas y autocompletado de turnos

- Corregido el orden del modal “Elegir ficha” en `/admin`: sus controles ahora existen antes de registrar eventos, así que el selector abre; fichas seleccionables por teclado, cierre con Escape y foco devuelto al botón que lo abrió.
- El listado de fichas valida la respuesta del servidor y permite reintentar si falla la carga.
- Al vincular una persona con una ficha, el vínculo del registro central queda disponible para autocompletar datos en próximos turnos.
- En `/gestion`, el autocompletado ahora ofrece completar DNI aunque el teléfono ya esté cargado (y viceversa), y solo rellena campos vacíos tras confirmación.

Registro breve de cambios importantes. Agregar una línea (o pocas) después de cada cambio grande — no hace falta detallar cada commit, para eso está `git log`.

## 2026-10-19 — Ficha de paciente más simple y guardado más confiable

Dentro de una ficha se oculta la búsqueda global y queda a mano «Volver a la lista». Se quitó el botón separado «Carga histórica»: cualquier movimiento permite elegir la fecha que corresponde. Se estilizaron los selectores ARS/USD y se apilaron los importes en pantallas angostas para que los campos sigan siendo cómodos. El autosave ya no deja el estado local como guardado cuando la API falla; el error permite reintentar al salir del campo. Se validan fechas de nacimiento reales y se añadieron teclados adecuados y anuncio accesible del estado de guardado.

## 2026-10-19 — Reparación de formularios de movimientos en /pacientes

Los botones "Agregar movimiento", "Entrega de dinero" y "Carga histórica" vuelven a abrir el formulario. `movHaber` está dentro de `.monto-moneda`, por lo que no tiene un `previousElementSibling`; al cambiar la etiqueta del monto, ese acceso nulo lanzaba un error antes de mostrar el formulario. Ahora se busca la etiqueta dentro del campo contenedor.

## 2026-10-19 — Etiquetas de formulario accesibles

Se vincularon las etiquetas visibles con sus controles en los formularios de turnos, gestión y fichas de pacientes. Tocar el rótulo enfoca el campo y las tecnologías de asistencia pueden anunciar su nombre.

## 2026-10-19 — Historial de movimientos más legible en /pacientes

Los movimientos anulados quedan ocultos inicialmente y se pueden mostrar con un control que indica cuántos hay; el estado se reinicia al cambiar de ficha. Esto evita que el historial tachado opaque los movimientos vigentes.

## 2026-10-13 — SEO: dominio nuevo, página "Dentista", 2 notas de blog, logo de VONN

- Dominio público: `odfrancovinzon.vonn.com.ar` (canonicals, sitemap, robots, llms.txt y JSON-LD). `vercel.json` redirige (308) las páginas públicas desde `od-francovinzon.vercel.app`; **no** redirige `/api`, `/gestion`, `/admin`, `/pacientes`, `/turno(s)`, `/t/`, fotos de recetas ni `/assets` (siguen en el dominio viejo, p. ej. el callback de Google OAuth de `api/gestion/pacientes.js`).
- Página nueva `/dentista-concepcion-del-uruguay/` y notas "Odontólogo, dentista, ortodoncista: ¿qué diferencia hay?" y "Cómo elegir un buen odontólogo". Home: título "Odontólogo y Dentista en Concepción del Uruguay", texto local y enlaces internos; JSON-LD con `alternateName` y `areaServed` (ciudad + Entre Ríos).
- Logo de VONN del pie corregido: el cuadrado del ícono era blanco y escondía las rayitas (ahora `#0A0A0A`).

## 2026-10-09 — Móvil: burbuja de Lucía, títulos; asistente con cadena de proveedores

- Lucía en celular es una burbuja chica abajo a la izquierda (antes se estiraba al ancho). Títulos con interlineado 1.2 y `text-wrap: balance`.
- `api/asistente.js` usa el mismo esquema que Aguamarina (`AI_*`/`SOFI_*` con respaldo `_2`/`_3`); si el modelo de una cuenta no existe, el diagnóstico lo muestra.

## 2026-10-09 — Asistente: soporte de Groq

- La clave de Faus es de Groq (no de xAI). `api/asistente.js` detecta el proveedor por el prefijo `gsk_` y usa `llama-3.3-70b-versatile`; con otra clave sigue usando xAI/Grok.

## 2026-10-09 — Asistente: tono más humano, hora actual, botón de WhatsApp

- El bot ya no ofrece "sacar turno": aclara que los turnos los coordina Ayelén por WhatsApp. Recibe fecha/hora de Argentina y si el consultorio está abierto.
- El WhatsApp sale como botón ("Escribinos por WhatsApp" / "Urgencias por WhatsApp") mediante las marcas `[[WHATSAPP]]`/`[[URGENCIAS]]`; se sacó la nota de datos personales.
- `GET /api/asistente` devuelve un diagnóstico (clave cargada, modelo, estado de xAI) sin mostrar la clave.

## 2026-10-09 — Asistente virtual con IA (Grok) en el sitio público

- Nueva función `api/asistente.js` (POST): llama a xAI (`grok-4.7`), límite de 20 mensajes cada 10 min por IP, solo mismo origen, sin guardar conversaciones. Prompt con datos reales del consultorio; no diagnostica, no inventa precios, deriva a WhatsApp.
- Widget flotante "Preguntanos" (`asistente.js` + `asistente.css`) en las páginas públicas (no en admin/gestión/subida de fotos). Aclara que es IA.
- Requiere `XAI_API_KEY` en Vercel. **api/ queda en 12 de 12 funciones.**

## 2026-09-24 — /admin: "Exportar todos los datos" de pacientes en Excel (.xlsx) y Markdown (.md)

- Reemplaza el botón viejo "Exportar todos los pacientes (CSV)" (solo nombre/apellido/DNI) por **"Exportar todos los datos (Excel)"** y **"(.md)"** en `/admin` → Datos de pacientes. El recurso viejo `export-pacientes-csv` sigue existiendo en el back.
- Recurso nuevo `export-pacientes-completo` (`&formato=xlsx|md`) en `api/gestion/admin.js` (sin archivo nuevo bajo `api/`). Armado del archivo en `lib/exportPacientesCompleto.js`.
- Excel con 3 hojas: **Pacientes** (una fila por paciente, todos los campos de la ficha + total/pagado/saldo, tratamientos realizados, primera/última visita, visitas y % de asistencia de la planilla consolidada, link a la ficha; incluye los pacientes "solo turno"), **Movimientos** y **Prestaciones obra social**. Encabezado fijo, filtros, fechas y montos como valores reales de Excel. Ordenado por apellido y nombre.
- El .xlsx se arma a mano (OOXML + zip) con **`fflate`** (dependencia nueva, chica y sin dependencias) — no se sumó una librería de Excel pesada.
- Solo lectura (no llama a `intentarRecuperarRespaldos()`), solo `ADMIN_KEY`, `Cache-Control: no-store`. Descarga por fetch + blob para que funcione en Safari de iPad.
- Verificado con datos simulados: el .xlsx abre en openpyxl y LibreOffice, el .md arma las tablas. Falta probar en el preview con datos reales.

## 2026-09-24 — /admin: export "Perfil anónimo de pacientes" (CSV)

Pedido de Fausto para el Buyer Persona de la facu (TPO Comunicación Multimedial):
- Botón nuevo en `/admin` → Datos de pacientes → Exportar: **"Exportar perfil anónimo (CSV)"**, con selector de 6/12/24/36 meses de turnos.
- Recurso nuevo `export-perfil-anonimo` dentro de `api/gestion/admin.js` (**sin archivo nuevo bajo `api/`**, siguen 11 de 12). La agregación vive en `lib/perfilPacientes.js` (funciones puras).
- **Solo totales y porcentajes**: franjas de edad, financiación (particular / obra social), obras sociales, localidades, tratamientos por categoría, plan de tratamiento, forma de pago, año de primera visita, turnos por día/hora/franja/mes, nuevos vs. recurrentes, canal de reserva, motivo (categoría), visitas por paciente y asistencia, más cruces edad×financiación, edad×tratamiento y día×franja.
- Privacidad: de las fichas solo se piden C8, C10:C11, C15 y los movimientos (nunca nombre, DNI, domicilio, Nº de afiliado ni teléfono); del Calendar no se usa el título; motivos y planes de tratamiento salen solo como categoría; localidades/obras sociales con menos de 3 pacientes se agrupan en "Otras".
- CSV con `;` y coma decimal (Excel en español). `&formato=json` devuelve lo mismo en JSON.
- Verificado con datos simulados (Google mockeado): no sale ningún dato identificable y no se piden celdas identificables. Falta probarlo en el preview con datos reales.

## 2026-08-25 — Review de calidad del sistema centralizado (2 bugs de runtime corregidos)

Aplicando la lección del día (cazar bugs con review manual antes de que los encuentre la
secretaria — el check de sintaxis no detecta errores de scope/runtime):
- **`esDni` fuera de scope** (commit `0bb29cf`): se declaraba dentro del `.map()` y se usaba
  en el `.then()` — `ReferenceError` al guardar el perfil con éxito. Declarado en el scope
  del handler.
- **Perfil "no encontrado" destruía la estructura** (commit `bee0562`): el `innerHTML`
  reemplazaba todo el perfil (y sus listeners); ahora el mensaje vive en un div dedicado.
- Verificación: sintaxis JS OK, producción 200, modos protegidos.

## 2026-08-25 — Fix: buscador de la sección Pacientes no encontraba pacientes (lección aprendida)

- **Síntoma** (reportado por Fausto): la pestaña "Pacientes" de /gestion mostraba solo el buscador y no encontraba pacientes.
- **Causa raíz**: la sección lee la planilla "Pacientes consolidados", que estaba incompleta — el backfill original (2026-08-14) nunca se confirmó y los upserts solo agregaban pacientes nuevos. Se asumió completa (usuario dijo "tiene filas") sin verificar.
- **Fix**: (1) utilitario temporal de repoblación ejecutado contra producción: **246 fichas + 187 turnos upsertados, verificado 0 errores por tandas** (el utilitario se ajustó para cuota: lotes de 4, pausa 800ms, backoff, y tandas ?maxFichas=/offset= — un bug TDZ en el return temprano de las tandas se detectó y corrigió); (2) **plan B**: el buscador `pacientes-central` cae a Calendar si la planilla no trae resultados — nunca queda vacío; (3) límite del listado subido de 50 a 500 (lista completa al entrar).
- Lección documentada en `decisions.md`: nunca dar por terminada una feature dependiente de datos existentes sin verificar que los datos están.

## 2026-08-25 — SISTEMA CENTRALIZADO DE PACIENTES (Fases 1-4, en producción)

Pedido de Fausto: un paciente = un único registro central, con DNI como identificador, sin duplicados, y **Ayelen siempre puede dar el turno aunque falten datos** (se completan después).

- **Fase 1 — Registro central fortalecido** (`lib/pacientesConsolidados.js`): columna `email` (encabezado A1:H1, migración idempotente), identidad por **DNI primero y teléfono después**, pacientes sin teléfono/DNI permitidos (solo nombre), fusión automática de filas duplicadas (misma persona con DNI y teléfono en filas separadas), búsqueda por DNI y por teléfono. Backfill de email desde turnos: ejecutado en dry-run (202 turnos, 0 emails históricos — se puebla con turnos nuevos y el perfil).
- **Fase 2 — Sección "Pacientes" en `/gestion`**: botón "Pacientes" en la barra de vistas, listado central con buscador por nombre/DNI/teléfono/email y badge "Con ficha / Sin ficha" (modo `pacientes-central` en `buscar.js`).
- **Fase 3 — Perfil central**: al tocar un paciente → datos editables (nombre/apellido/DNI/teléfono/email), estado de ficha con botón "Abrir/Crear ficha", lista de turnos pasados y futuros (modo `perfil-paciente`), y "+ Nuevo turno" que autocompleta el formulario.
- **Fase 4 — Nuevo turno potenciado**: el autocompletado usa el registro central (muestra el DNI, distingue homónimos, busca por DNI), opción "+ Crear nuevo paciente" cuando no hay resultados (el paciente queda registrado al guardar el turno), campo **email** en el formulario, y **teléfono OPCIONAL** — Ayelen da el turno con los datos que tenga.
- **Fase 5 — Sincronización cuidada** (`accion=actualizar-paciente-central`): editar un dato central actualiza el registro + la ficha si existe + los turnos **futuros** del paciente (teléfono/email); nunca se reescriben los históricos.

Comprobación (para Ayelen/Franco): en `/gestion` → pestaña **Pacientes** → buscar a alguien → abrir perfil → editar y guardar; y al dar un turno sin teléfono, que guarde igual.

## 2026-08-24 — Cierre: limpieza de filas fantasma COMPLETA + utilitarios dados de baja

- **Limpieza de filas fantasma EJECUTADA en producción** (con el consultorio cerrado y el `CRON_SECRET`): la contaminación era **masiva** — se limpiaron **~40.000 filas fantasma de prestaciones** (strings `'FALSE'` de la validación de casilla mal aplicada) en la mayoría de las 246 fichas. El utilitario se ajustó en el camino: rangos acotados a 500 filas, corrida por tandas (`?maxFichas=`/`?offset=`) y bloques 100% fantasma limpiados con 1 `values.clear` en vez de cientos de `batchClear` (las tandas masivas agotaban la cuota de escritura). **Verificado por tandas: 0 filas fantasma en las 246 fichas.**
- **Migración de fechas de nacimiento COMPLETA**: 217/246 fichas con fecha canónica `DD/MM/AAAA`, 0 pendientes (1 ilegible legítima que no matchea el patrón — se deja tal cual).
- **Ambos utilitarios dados de baja del código** (regla del proyecto): `migrar-fecha-nacimiento-una-vez` y `limpiar-filas-fantasma-una-vez`, más sus funciones puras (`normalizarFechaNacimientoTexto`, `esFilaFantasma`). Quedan en el historial de git si algún día hacen falta.
- El fix del bug del mes de nacimiento (2026-08-24) queda aplicado a los datos existentes: las fechas de las 217 fichas ya no pueden "perder el mes".


## 2026-08-24 — Migración de fechas de nacimiento EJECUTADA (utilitario `migrar-fecha-nacimiento-una-vez`)

Corrida real contra producción con `CRON_SECRET` (que Fausto configuró en Vercel). Resultado: de 246 fichas, **~214 quedaron con la fecha en formato canónico `DD/MM/AAAA`** (la mayoría en la primera corrida, las últimas 9 en una segunda), 1 ilegible (no matchea el patrón — no se toca), y ~5 fallaron por **cuota de lectura de Google** ("Quota exceeded Read requests per minute per user" — compartida con el tráfico real en horario de atención). El utilitario quedó ajustado para cuota (lotes de 2, pausa 1.5s, backoff de reintentos 1500ms) y sigue en el código para re-correr los pendientes cuando la cuota esté libre (fuera del horario de atención).

**Pendiente:** re-correr `limpiar-filas-fantasma-una-vez` (dry-run → real) en un momento de baja actividad — la cuota saturada impidió completar la corrida en horario de atención (2 intentos, sin respuesta). Después se sacan ambos utilitarios del código (regla del proyecto).

## 2026-08-24 — Feature: Apple Liquid Glass sutil en las 3 páginas (pedido del 2026-08-06, ítem 7)


Rama `feature/liquid-glass`, mergeada a `main` (commit `62ba268`). Detalle en `tasks.md`.

- Vidrio esmerilado sutil (`backdrop-filter: blur(8px) saturate(1.2)` con tinte crema `rgba(250,249,246,...)`) en las tarjetas principales: `.card`/`.ig-card` (home, `styles.css`), `.card` (turnos: calendario/horarios/formulario), `.agenda`/`.panel`/`.sidebar` (gestion).
- Envuelto en `@supports` con prefijo `-webkit` (Safari): navegadores sin soporte quedan con el fondo sólido de siempre. No toca el `@media print` del ticket.
- Decisión acordada con Fausto: las 3 páginas, intensidad sutil. Falta la verificación visual (desktop + celular).

## 2026-08-24 — Feature: feriados argentinos en /gestion (pedido del 2026-08-06, ítem 4)


Rama `feature/feriados-argentinos`, mergeada a `main` (commit `9505f7c`). Detalle en `tasks.md`.

- Fuente: `api.argentinadatos.com/v1/feriados/{anio}` — la MISMA API que ya usa `/admin` para el dólar blue (gratis, sin key). Nuevo `lib/feriados.js` (cache 24h, fallback seguro, verificado contra la API real).
- **Badge en la agenda de `/gestion`**: bajo la barra de fecha, "🎉 <nombre>" con el estado (se atiende ✓ / no se atiende) y botón "Quitar" para desmarcar. Nuevo modo `buscar?modo=feriados` (devuelve `{feriado, atendido, bloqueado}`).
- **Tarea "¿Se atiende este día?"** en el sidebar/modal (feriados de los próximos 14 días sin decidir): **Sí** → marcador `FERIADO_ATENDIDO` (evento all-day, patrón `BLOCK_MARKER`, sin base de datos); **No** → bloquea el día completo con motivo "Feriado" (la tarea "Reorganizar turnos" ya existente se activa sola si había turnos). Acciones `marcar-feriado-atendido`/`desmarcar-feriado-atendido` en `api/gestion/bloqueos.js` (idempotentes).
- Incluye todos los tipos de feriado de la API (inamovibles, trasladables, puentes, no laborables). `/turnos` no cambió (los feriados se manejan bloqueando el día, como ya hacía el sistema).
- Verificado: módulo de feriados contra la API real, sintaxis e imports OK, en producción el modo responde 401 sin clave. **Falta la verificación visual de Ayelen** (badge + Sí/No en un feriado real).

## 2026-08-24 — Baja definitiva del backfill de consolidados (planilla confirmada poblada)

Fausto confirmó que la planilla "Pacientes consolidados (no tocar)" está poblada (por los upserts normales de turnos/fichas). Se eliminó del código (commit `b7817fd`): el modo público `backfill-consolidado-q7m3`, la función `backfillConsolidado()` y `reemplazarTodasLasFilas()` (solo la usaba el backfill). Verificado: módulo carga OK, 0 referencias restantes, en producción el modo ya no existe (401). Quedan los 2 utilitarios de migración (auth `CRON_SECRET`, dry-run) pendientes de correr.

## 2026-08-24 — INCIDENTE detectado y resuelto: módulo de pacientes caído en producción

- **Síntoma**: `FUNCTION_INVOCATION_FAILED` (500) en TODO `api/gestion/pacientes.js` — fichas, fotos y recetas caídas (las páginas estáticas seguían en 200, por eso pasó desapercibido hasta probar la API).
- **Causa raíz**: la limpieza de código muerto sacó `reemplazarTodasLasFilas()` de `lib/pacientesConsolidados.js`, pero el "revert parcial" del backfill (decisión de mantenerlo hasta confirmar que corrió) restauró `api/gestion/pacientes.js`, que la importa → **import roto** (`does not provide an export named 'reemplazarTodasLasFilas'`) → el módulo entero no cargaba.
- **Fix** (commit `83a7c46`, hotfix directo a `main`): restaurada `reemplazarTodasLasFilas()` con comentario documentando el incidente. Verificado en producción: `buscar-publico` 200 con datos reales, modos nuevos 401 sin clave, home 200.
- **Lección**: al hacer "revert parcial" de un archivo, verificar que los otros archivos del mismo commit original sigan consistentes (imports rotos no se ven en `node --check` de un solo archivo — correr `node -e "import(...)"` del módulo completo antes de mergear, y probar la API real después del deploy, no solo las páginas).

## 2026-08-24 — Limpieza profesional y actualización de docs (rama `chore/limpieza-y-docs`)

- Sacado `getSheetsClient()`/`getDriveClient()` de `lib/googleCalendar.js` — clientes de cuenta de servicio sin ningún call site (el módulo de Pacientes usa los clientes OAuth de `lib/googleOAuthPacientes.js`).
- Sacado `reemplazarTodasLasFilas()` de `lib/pacientesConsolidados.js` — solo lo usaba el backfill.
- **El backfill `modo=backfill-consolidado-q7m3` se mantiene por ahora** (ver decisión con Fausto, 2026-08-24): no se confirma si llegó a correrse; se saca apenas se verifique la planilla "Pacientes consolidados (no tocar)" o se corra una vez más.
- Docs actualizados: `CLAUDE.md` y `architecture.md` ya no dicen que no existe `vercel.json` (sí existe: cron de salud + rewrite `/t/:codigo` + `maxDuration` + `includeFiles`), lista real de `api/` (11 de 12, incluye `agregar-dni.js`), `GEMINI_API_KEY` marcada en desuso, y las secciones del chatbot (`api/chat.js`) y asistente IA (`asistente.js`) — ambos ELIMINADOS el 2026-08-13 — quedaron marcadas como obsoletas en `architecture.md`.

## 2026-08-24 — Fix de los 2 problemas reportados por la secretaria (fecha de nacimiento + alta de prestaciones)

Rama `fix/fecha-nacimiento-y-prestaciones`.

**1. Mes de nacimiento que "aparece borrado"** — causa raíz doble:
- El backend guardaba `fechaNacimiento` con `valueInputOption: USER_ENTERED` → Sheets la convertía a serial de fecha (la celda C8 tiene formato de fecha) y al releerla devolvía un formato variable sin pad (`7/7/2026`). El `<select>` de mes del frontend usa opciones `01`..`12` con cero a la izquierda, así que `fnMes.value = "7"` no matcheaba ninguna opción y el mes quedaba en blanco ("aparecía borrado").
- Fix: `fechaNacimiento` pasa a `CAMPOS_TEXTO_CRUDO` (se guarda como texto crudo `DD/MM/AAAA`, igual que teléfono/nº de afiliado — ninguna fórmula depende de que sea fecha), y `renderFicha()` normaliza el mes con pad (`String(Number(m)).padStart(2,'0')`) al rellenar el select, así también las fichas viejas que ya quedaron como fecha se muestran bien.

**2. Error "La fila 2001 ya tiene datos cargados" al agregar prestaciones** — causa raíz: la contaminación documentada de `'FALSE'/'TRUE'` (string) que deja la validación de casilla aplicada por error a columnas de texto hacía que `primeraFilaLibre()` no encontrara ninguna fila "vacía" en el rango J18:M2000 (exige las 4 columnas vacías) y devolviera `18 + filas.length = 2001`, una fila FUERA del rango. La traba de seguridad (`confirmarFilaLibre`) al releer J2001:M2001 encontraba contaminación y tiraba el error — el alta quedaba bloqueado para siempre en esas fichas.
- Fix: nuevo `esCeldaConDatoReal()` en `lib/pacientesSheet.js` (criterio único de "celda con dato real": descarta vacío, checkbox desmarcado `false` y los strings `'FALSE'/'TRUE'` de contaminación) usado por `primeraFilaLibre()` y `confirmarFilaLibre()` — la contaminación ya no se cuenta como datos y las filas fantasma se reutilizan (escribir sobre ellas es seguro, no son datos reales). `primeraFilaLibre()` ahora devuelve `null` si no hay fila libre dentro del rango (nunca 2001), y `confirmarFilaLibre()` valida que la fila esté dentro de 18..2000 con mensaje claro. Aplica también a movimientos (mismo patrón).
- Verificado con test aislado de `primeraFilaLibre` (8 casos, todos PASS) y `node --check` de los archivos tocados. Falta probar en el preview de Vercel / producción real contra Sheets (sin credenciales en este entorno).

## 2026-08-13 (decimocuarta vuelta) — Panel /admin completo

Corrida de punta a punta sin pausas, a pedido explícito del usuario (rama `feature/panel-admin`).

- Panel nuevo `/admin` (clave propia `ADMIN_KEY`) con las 9 secciones pedidas: horarios/agenda, textos y plantilla de WhatsApp, listas desplegables, radios, datos de pacientes (búsqueda + exports PDF/CSV), accesos (rotar `GESTION_KEY`), registro de actividad, monitoreo técnico y dashboard de métricas. Detalle completo en `architecture.md`, sección "Panel /admin".
- Fusionó `bloqueo-dia.js` + `bloquear-horario.js` → `api/gestion/bloqueos.js` para liberar el cupo de `api/gestion/admin.js` dentro del límite de 12 funciones serverless — sigue en 12/12, sin margen para el próximo endpoint.
- Nueva dependencia: `pdfkit` (exports en PDF). Nuevas variables de entorno: `ADMIN_KEY` (obligatoria para que `/admin` funcione), `VERCEL_API_TOKEN` (opcional, solo para rotar `GESTION_KEY` desde el panel).
- `lib/googleCalendar.js` se tocó de forma puramente aditiva (parámetros opcionales `schedule`/`slotMinutes` en `getDisponibilidadMes`/`getHorariosLibresDia`/`crearTurno`, default = lo de siempre) para que los horarios configurados desde `/admin` apliquen en `/turnos`, `/gestion` y el chatbot sin duplicar la lógica de disponibilidad. `isValidGestionKey()` no se tocó (ver `decisions.md`).
- Probado: sintaxis revisada a mano línea por línea (sin Node.js disponible en este entorno para `node --check` ni para correr nada — se verificó balance de llaves/paréntesis con Python y una lectura completa de cada archivo tocado). No se pudo probar en vivo contra Calendar/Sheets reales ni contra el preview de Vercel real — los deployments de preview de este proyecto tienen protección SSO de Vercel (ver la "Limitación conocida" de `CLAUDE.md`) y este entorno no tiene sesión de Vercel ni de GitHub CLI para inspeccionar el deploy por API. Se mergeó a `main` con ese nivel de verificación (más liviano que lo habitual) por pedido explícito de Fausto. Revisar `/admin` a fondo en producción cuanto antes.

## 2026-08-13 (decimotercera vuelta) — Nombre/Apellido separados, Title Case en turnos, cards de /pacientes compactas

- `/turnos`: Nombre y Apellido pasan a ser dos campos obligatorios separados (antes un solo "Nombre y apellido"). "Nuevo turno" de `/gestion` ya los tenía separados, faltaba exigir apellido.
- Nombre/apellido se normalizan a Title Case al guardar, igual que las fichas — se refleja en agenda, ticket, WhatsApp y confirmación.
- Tarjetas de "Pacientes de hoy"/"¿Es este paciente?" más compactas sin achicar la letra; títulos de esas secciones más grandes.

## 2026-08-13 (duodécima vuelta) — DNI obligatorio, auto-refresh de /pacientes, loading states, copy de /turnos

Corrida de punta a punta sin pausas, a pedido explícito del usuario (rama `fix/dni-refresh-loading-copy`, probada offline y mergeada directo).

- DNI pasa a ser obligatorio (misma validación que teléfono) en `/turnos` y en "Nuevo turno" de `/gestion` — este último no tenía el campo, se agregó de cero (formulario + `api/gestion/crear-turno.js`).
- `/pacientes` se auto-refresca cada 60s (lista, duplicados, "Pacientes de hoy"/"¿Es este paciente?"), con diff antes de repintar para no parpadear ni perder el scroll, y se pausa por completo con una ficha abierta o un campo con foco.
- Todas las acciones de `/pacientes` (crear/guardar/eliminar/fusionar, Sí/No de match) muestran spinner + texto y deshabilitan el botón mientras están en curso.
- `/turnos`: texto de "turnos programados/urgencia" más chico con salto de línea controlado; cartel de "ningún horario te queda cómodo" rediseñado con borde dorado, letra grande y mejor redactado.
- El texto de compartir turno ahora incluye fecha/hora antes del link, no solo la URL pelada.
- Probado: formato del texto de compartir con un test aislado (4/4 casos); layout de `/turnos` y campo DNI nuevo confirmados con capturas reales; spinner de carga confirmado visualmente. Sin backend/credenciales de Google en este entorno, no se pudo probar en vivo el bloqueo real de "Confirmar" sin DNI ni el auto-refresh contra datos reales.

## 2026-08-13 (undécima vuelta) — Legibilidad y match de paciente en /pacientes: nombres completos, letra más grande, Sí/No permanente

Corrida de punta a punta sin pausas, a pedido explícito del usuario (rama `fix/pacientes-legibilidad-match`, probada offline y mergeada directo).

- "Pacientes de hoy" y "¿Es este paciente?" pasaron de chips angostos a filas de ancho completo: nombre del paciente y título del turno enteros, sin truncar, con letra más grande (17px nombre, 13.5px hora/turno).
- Botón único ambiguo reemplazado por "Sí"/"No": "Sí" vincula teléfono↔ficha (por DNI) de forma permanente y sube el turno a "Pacientes de hoy" sin abrir la ficha; "No" descarta el turno de ambas listas de forma permanente para ese teléfono, sin tocar la ficha. Se guarda en una hoja nueva y propia (`Mapeo teléfono-ficha (no tocar)`, se crea sola la primera vez que hace falta).
- Corrección automática y bidireccional del nombre al confirmar un match: el más completo (por cantidad de palabras, luego longitud) corrige al menos completo tanto en la ficha como en el turno de Calendar, y se vuelve a aplicar solo (re-confirmación silenciosa) en cada turno siguiente de la misma persona.
- Probado: lógica de completitud de nombre y armado de mapeos con un test aislado (5/5 casos correctos); layout nuevo confirmado con capturas reales en desktop y mobile. Sin credenciales de Google en este entorno, no se pudo probar el flujo Sí/No contra un turno real — queda pendiente una prueba manual con un turno de prueba.

## 2026-08-13 (décima vuelta) — Fichas (Title Case, tamaños), encabezado de /turnos, subtítulo de compartir, botón Confirmar solo cerca de la fecha

Corrida de punta a punta sin pausas, a pedido explícito del usuario (rama `feature/fichas-turnos-mejoras`, probada offline y mergeada directo).

- Fichas: nombre/apellido/localidad/domicilio/obra social/plan/tratamiento ya no fuerzan mayúscula al tipear — se normalizan a Title Case recién al guardar (`aTituloCase()` nuevo, `lib/pacientesSheet.js`). Migración de una sola vez corrida contra producción real (autenticada con `CRON_SECRET`, primero en `dryRun`): **210/210 fichas migradas, 0 errores** — código de la migración borrado del repo después. En el camino se corrigieron dos bugs reales encontrados durante la corrida (paréntesis/guiones no contaban como límite de palabra en `aTituloCase`; la paginación de `listarArchivosPacientes` no tenía orden estable entre llamadas) — ambos ya en el commit final, ver `tasks.md` para el detalle.
- Tarjeta "Datos del paciente" más angosta (340px→296px). Letra más grande en nombre/apellido del título, Saldo/estado financiero, y la tabla de movimientos — a pedido específico para que Franco los lea sin esfuerzo.
- `/turnos`: encabezado sin el texto de horario fijo ni la dirección, redacción más cálida, y la tarjeta de horarios encontrados con borde dorado y título grande para que se note más.
- Subtítulo chico debajo de "Guardar acceso a mi turno" explicando para qué sirve.
- `/turno`: el botón "Confirmo el turno" solo aparece dentro de las 72hs previas al turno (mismo link siempre, timezone Argentina fijo).

## 2026-08-12 (novena vuelta) — Link corto de gestión de turno (/t/CODIGO) + tono del link en el WhatsApp

Rama `feature/link-corto-turno`. **Sin probar contra Calendar/Vercel real** — este entorno no tiene credenciales de Google ni acceso a la API de Vercel. Ver `tasks.md` para el detalle exacto de qué se verificó de forma aislada (generación/extracción del código) y qué queda pendiente de confirmar en vivo antes de mergear.

- Código corto de 6 caracteres (`Código corto: XXXXXX` en la description, mismo patrón que el resto de los campos), generado al crear el turno o "al vuelo" la primera vez que hace falta para uno viejo (sin migración masiva).
- Endpoint público `/t/:codigo` vía rewrite en `vercel.json` (no un archivo nuevo en `api/` — sigue en 12 funciones), busca en los dos calendarios y redirige (302) al link largo; si no existe, página de error simple con WhatsApp.
- Link corto ahora usado en "Guardar acceso a mi turno" (`/turnos`), el mensaje de WhatsApp y el QR del ticket (`/gestion`).
- Reescrita solo la línea del link en el mensaje de WhatsApp (tono más directo) — el resto del mensaje (voz de Ayelen) intacto. El 👇 sugerido se dejó afuera por el bug ya conocido de emojis corrompidos en `wa.me`.
- Meta tags Open Graph agregadas a `/turno` para que el link corto tenga una vista previa decente en WhatsApp (no se pudo confirmar visualmente desde acá).

## 2026-08-12 (octava vuelta) — Tarjeta de confirmación de /turnos (cartel de horarios, compartir acceso, calendario unificado) + 2 ajustes en /gestion

Rama `feature/turno-confirmacion-mejoras`.

- Cartel de "respetá los horarios" movido adentro de `#success-card`/`#success-card-nuevo` (texto corto, rojo terracota, ya no una tarjeta aparte perdida al final).
- Botón de WhatsApp reemplazado por "Guardar acceso a mi turno": `navigator.share()` nativo con el link permanente del turno, nunca visible como texto; fallback a copiar al portapapeles + toast cuando no hay Web Share API.
- Botones de Apple/Google Calendar unificados en uno con popup de elección. Se agregó el link de gestión del turno en la descripción/notas de ambos. Se confirmó (con un test aislado de las funciones de fecha, ver `tasks.md`) que la URL de Google Calendar arma bien fecha/hora/título/ubicación — antes no estaba confirmado.
- `/gestion`: badge Confirmado/Sin confirmar y el ícono de WhatsApp+lápiz, un poco más grandes que la vuelta anterior (habían quedado muy chicos).
- Probado con clicks reales sobre una copia temporal (CDN externo mockeado, sin acceso a internet en este entorno de test) — ver `tasks.md` para el detalle completo de qué se confirmó y qué queda pendiente de probar en un iPhone/Android real (Web Share API, .ics en Apple Calendar).

## 2026-08-12 (séptima vuelta) — DNI en /turnos + cruce de fichas + reintentos/cron + formato de fichas, MERGEADO SIN PROBAR EN PREVIEW

**Excepción a la regla permanente de rama+preview** (ver `CLAUDE.md`): este entorno no tuvo `gh` ni acceso a la API de Vercel para encontrar la URL del preview, ni Node instalado para simular localmente como en vueltas anteriores. Se avisó el riesgo explícitamente (la vez que se saltó este paso fue justo el incidente del Proxy que tiró producción abajo, ver más abajo "quinta vuelta") y el usuario pidió mergear a `main` igual. **Falta confirmar en producción real** los 4 escenarios de este pedido y setear `CRON_SECRET` en Vercel.


- **Mensaje de WhatsApp**: confirmado contra el pedido nuevo, ya cumplía el texto exacto (sin cambios de código). Emoji 🤗 pedido de nuevo, dejado afuera de nuevo por el mismo motivo ya documentado.
- **Campo DNI opcional en `/turnos`**: `turnos/index.html` (input `#f-dni`, solo el formulario público del paciente, `/gestion` no se tocó), viaja a `api/reservar.js` → `crearTurno()` (`lib/googleCalendar.js`), se guarda como línea `DNI: ...` en la description del evento. Helper nuevo `extraerDni()`.
- **Cruce de fichas por niveles** (`pacientes/index.html`): DNI exacto → nombre exacto → mismo teléfono + nombre parecido (Levenshtein, sección nueva "¿Es este paciente?", requiere confirmación manual) → sin match. Endpoint liviano nuevo `modo=telefono` en `api/gestion/pacientes.js` (una celda, no la ficha completa) para no pagar el costo de traer teléfono de cada ficha en bulk.
- De paso: reintentos agregados a `moverPropio()` (`api/reservar.js`) y `api/gestion/turnos-dia.js`, que habían quedado afuera del pase de reintentos de vueltas anteriores.
- **Bloque 2 (reintentos + cron de salud)**: `conReintentos` agregado a todas las llamadas de Sheets/Drive que faltaban en `api/gestion/pacientes.js` (~25 call sites), más anti-duplicado en `crearPaciente()` (mismo criterio que `crearTurno`). `vercel.json` nuevo con cron diario a las 4:00 AM Argentina (`0 7 * * *` UTC) → `modo=healthcheck` en `api/gestion/pacientes.js` (sin archivo nuevo, sigue en 12 funciones), autenticado con `CRON_SECRET` (no `GESTION_KEY`, para no exponerla en `vercel.json`). Prueba Calendar + Sheets/Drive sin crear datos reales; si falla, email de alerta. Falta setear `CRON_SECRET` en Vercel.
- **Bloque 3 (formato de fichas)**: DNI mostrado con puntos de miles (`formatearDni()`, solo presentación, el dato guardado sigue siendo dígitos crudos) en los 4 lugares donde aparece. Botones "Estado de prestación obra social" y "Volver a la lista" más grandes. Estado financiero: Total y Pagado ocultos de la vista (siguen calculándose igual, backend sin cambios), queda solo Saldo + indicador al día/días sin pago. El formato mayúscula-solo-primera-letra en Nombre/Apellido/etc. ya estaba resuelto de antes, no hizo falta tocar nada.
- Pendiente: probar todo en preview de Vercel (escenarios pedidos) antes de mergear a `main`.

## 2026-08-12 (sexta vuelta) — Fila de `/gestion` más liviana + fix del mensaje de WhatsApp, primera vez en rama+preview

- **Proceso nuevo**: primera vuelta hecha siguiendo la regla recién agregada a `CLAUDE.md` — rama separada (`fix/gestion-fila-botones-whatsapp`), probada en el deploy de preview de Vercel de esa rama, recién mergeada a `main` después de confirmar. Directamente a raíz del incidente de la vuelta anterior.
- **Badge "Confirmado"/"Sin confirmar" más chico**: 10.5px → 8.5px, padding 3px 9px → 2px 7px, mismos colores.
- **"Editar tel." integrado al botón de WhatsApp**: en vez del botón "Editar tel." aparte, un recuadro (`box-shadow`, sin agregar un border real que cambie el tamaño) alrededor del ícono verde de WhatsApp con un lapicito SVG chico superpuesto en la esquina inferior derecha (`PENCIL_ICON` nuevo, mismo estilo Feather que `TRASH_ICON`/`PRINTER_ICON`). Mismo `data-action="editar-tel"` de siempre — cero cambios en `abrirAgregarTelefonoInline()` ni en el backend.
- **Mensaje de WhatsApp**: sacado el nombre del saludo (decía "Hola, buenas tardes [Nombre]!!! ... tiene turno [Nombre] con Franco...", repetido dos veces) — ahora "¡Hola, buenos días/buenas tardes!" genérico, el nombre queda una sola vez en la parte del turno.

## 2026-08-12 (quinta vuelta) — INCIDENTE: producción caída (Calendar/Sheets/Drive), hotfix

- **Síntoma**: agenda de `/gestion` mostrando "No se pudo cargar la agenda" — reportado urgente por el usuario, consultorio sin poder trabajar. Diagnóstico encontró que el alcance era mayor: `api/disponibilidad` (público, usado por `/turnos` para reservar) también devolvía 500, así que la reserva de turnos también estaba caída.
- **Causa raíz**: `envolverConReintentos()` (`lib/retry.js`, subido en la vuelta anterior) envolvía `getCalendarClient()`/`getSheetsClient()`/`getDriveClient()`/los dos clientes de `lib/googleOAuthPacientes.js` en un `Proxy` que reenvía `receiver` en `Reflect.get()`. Las clases de `googleapis`/`google-auth-library` (v174) usan campos privados nativos — un getter interno corriendo con `this` = el Proxy tira `TypeError: Cannot read private member...`. Rompía cualquier llamada a Calendar/Sheets/Drive, en cualquier endpoint, a cualquier profundidad.
- **Fix**: se revirtió el wrapping — los 5 getters vuelven a devolver el cliente de `googleapis` sin envolver. `lib/retry.js` queda en el repo sin usar. Ver `decisions.md`, nueva sección "Incidentes en producción", para la lección completa y cómo reintentar esto bien en el futuro (si se quiere).
- Diagnóstico hecho con un solo request directo a `api/disponibilidad` en producción (no un loop — ver la nota de `CLAUDE.md` sobre no hacer polling agresivo). Verificación del fix con chequeos espaciados ≥25s.

## 2026-08-12 (cuarta vuelta) — Confirmación de turno: link en el WhatsApp, badge verde/rojo en `/gestion`, 4 botones en `/turno`

- **Campo nuevo `Confirmado: Sí/No`** en la description del evento (`extraerConfirmado()`/`escribirConfirmado()` en `lib/googleCalendar.js`, mismo patrón que `Teléfono verificado`) — default "Sin confirmar" para cualquier evento sin la línea, sin migración necesaria.
- **`api/reservar.js` suma `accion: 'confirmar'`** (pública, mismo modelo de seguridad que obtener/mover/cancelar — conocer el `eventId` alcanza) y `accion: 'obtener'` ahora devuelve `confirmado` también. **`api/gestion/evento.js` suma `accion: 'confirmar'`** (protegida, toggle con `GESTION_KEY`) — mismo campo, dos formas de escribirlo. **`api/gestion/turnos-dia.js`** expone `confirmado` por item.
- **Indicador en `/gestion`**: badge verde "✓ Confirmado" / rojo "● Sin confirmar" en cada fila de turno/sobreturno, que es a la vez el toggle (un click cambia el estado, `confirmarToggle()`, actualización local sin refetch). Variable `--confirmado` nueva en el `:root` del archivo.
- **Mensaje de WhatsApp de recordatorio reescrito** (`mensajeRecordatorio()`): saludo dinámico "buenos días"/"buenas tardes" según la hora real en Argentina en el momento de tocar el botón, "con Franco" y "Te esperamos" (revierte una decisión anterior, ver `decisions.md`), y una línea final con el link a `/turno` (`armarLinkTurno()`, helper nuevo compartido con `abrirTicketPreview()` — antes cada uno armaba su propia URL). **Sin el emoji 🤗 pedido**, a propósito, por el bug ya comprobado de `wa.me`/emoji (ver `decisions.md`) — se avisa explícitamente en vez de agregarlo en silencio o sacarlo sin avisar.
- **Cuatro botones en `/turno`** (`#post-actions-card`): "✅ Confirmo el turno" (nuevo, sin restricción de fecha — disponible siempre, incluso el mismo día; pasa a "✓ Turno confirmado" deshabilitado al confirmar, estado inicial reflejado desde `accion: 'obtener'`, se resetea después de reprogramar), "Reprogramo día y horario" y "Cancelo el turno" (ya existían, relabeleados a la nueva voz en primera persona), y "No estoy seguro" (nuevo — abre una tarjeta con disclaimer, un botón que reusa el mismo flujo de reprogramar, y una nota + botón de WhatsApp para cuando ningún día/horario sirve).
- Probado de punta a punta con servidor estático local + `fetch` mockeado (sin credenciales de Google): en `/turno`, "Confirmo el turno" → "✓ Turno confirmado" + toast; "No estoy seguro" → disclaimer con botón de reprogramar + botón de WhatsApp; reprogramar completo (elegir día 20, horario 09:00, confirmar) funciona y resetea el botón de confirmar; cancelar deja "Turno cancelado" visible sin cards huérfanas. En `/gestion` logueado con datos simulados (un turno sin confirmar + un sobreturno confirmado): badges con los colores correctos, `href` del botón de WhatsApp decodificado con el texto y el link exactos esperados (`tipo=sobreturno` presente solo en el sobreturno), toggle del badge cambia el estado y muestra el toast. No probado contra producción real (sin `GESTION_KEY` en esta máquina).
- **Este commit también sube reintentos automáticos + alertas por email** (`lib/retry.js`, `lib/alertas.js`, envolviendo `getCalendarClient()`/`getSheetsClient()`/`getDriveClient()`/los dos clientes de `lib/googleOAuthPacientes.js`, más `avisarFallo()` en el catch de casi todos los endpoints bajo `api/`) — código encontrado ya escrito en el disco de una vuelta anterior que había quedado sin commitear. Se revisó: acotado, nunca reintenta errores reales (401/403/400/404), nunca rompe un endpoint si falta `RESEND_API_KEY` (variable nueva, opcional, agregada a `CLAUDE.md`). Se subió junto con esta vuelta en vez de quedar pendiente indefinidamente — no fue parte del pedido de esta conversación. Ver `architecture.md`.

## 2026-08-12 (tercera vuelta) — `/turnos`: cartel de respeto de horarios + aviso de WhatsApp antes de reservar

- **Cartel previo a la reserva**: nota (`#sin-horario-note`, mismo estilo `.info-note` del resto de la página) justo arriba del calendario — "¿Ningún día u horario te queda cómodo? Escribinos por WhatsApp — siempre le encontramos la vuelta para conseguirte un lugar." Se oculta/muestra junto con `#calendar-card` (el mismo elemento que ya se ocultaba al entrar por el QR legado `/turnos?eventId=` y volvía a mostrarse al tocar "Cambiar día y horario"), así queda coherente en los tres flujos (reserva normal, reprogramar, QR).
- **Tarjeta de "respeto de horarios" en la pantalla de éxito** (`#respeto-horarios-card`): mensaje cálido pidiendo cancelar/reprogramar con tiempo si no se puede asistir, más un botón de WhatsApp ("Guardá nuestro WhatsApp para modificar o cancelar", mismo número que ya usa "Escribinos por WhatsApp" arriba de la página) para que quede agendado como canal alternativo. Se muestra siempre junto a `#post-actions-card` (reserva nueva, reprogramación, y el punto de entrada por QR) — mismo patrón de visibilidad ya usado en el archivo, sumado a los mismos puntos donde ya se togglea `postActionsCard` en vez de crear un mecanismo nuevo.
- Probado con un servidor estático local (sin credenciales de Google, mismo motivo de siempre): el cartel previo se ve arriba del calendario con el estilo correcto, y forzando visibles `post-actions-card`/`respeto-horarios-card` se confirmó el texto, el orden y que el link de WhatsApp apunta a `https://wa.me/5403442457764`. No probado contra producción real.

## 2026-08-12 (segunda vuelta) — Fichas de pacientes: layout desktop, sidebar, autocompletado cruzado de teléfono

- **Layout aprovechando el ancho en desktop (≥1000px, mismo breakpoint que `/gestion`)**: `#app` pasa de un `max-width` fijo de 720px (centrado, con márgenes enormes en pantallas anchas) a un layout de dos columnas — `.sidebar` (260px, resumen del día) + `.main-content` (hasta 900px). Mobile queda sin ningún cambio visual: `.sidebar` tiene `display:none` por defecto y `.main-content` conserva el mismo `max-width:720px` de siempre. Dentro de la ficha de un paciente, "Datos del paciente" pasa a una columna izquierda fija de 340px y "Estado financiero" + "Movimientos" (+ el formulario de nuevo movimiento) a una columna derecha que aprovecha el resto del ancho — antes las tres secciones iban apiladas una debajo de la otra sin importar el ancho de pantalla.
- **Sidebar con resumen, mismo estilo y datos que `/gestion`**: "Hola, Franco" + fecha de hoy (`Intl.DateTimeFormat('es-AR', {weekday:'long', day:'numeric', month:'long'})`, timeZone explícito, nunca getters locales), "N turnos hoy" y "N huecos libres hoy". Reusa el mismo fetch a `api/gestion/turnos-dia.js` que ya hacía "Pacientes de hoy" (un solo request cumple las dos funciones) más un fetch nuevo a `api/disponibilidad?modo=dia` (endpoint público existente, sin `GESTION_KEY`) para los huecos libres — no se sumó ningún endpoint nuevo.
- **Tareas pendientes en el sidebar — únicamente fichas duplicadas por DNI**, a propósito sin ningún otro tipo de tarea (mismo estilo visual `.task-item.urgent` que `/gestion`, reusando los mismos grupos que ya calcula `calcularGruposDuplicados()` para el cartel de la pantalla principal). "Revisar" en cada tarea navega directo a la vista de duplicados. Sección oculta por completo si no hay ninguna ficha duplicada pendiente.
- **Autocompletado cruzado de teléfono, automático y sin popup, solo cuando el campo está vacío** (nunca sobrescribe un dato ya cargado):
  - **Turno → ficha**: al abrir una ficha sin teléfono, se busca (mismo `telefono-turnos` ya existente, coincidencia amplia por nombre+apellido exacto, no limitada a "hoy") un turno con teléfono; si hay uno solo, se completa y se guarda solo (`actualizar-campo`), sin ningún diálogo de confirmación — a diferencia del autocompletado ya existente al *crear* un paciente, que sí pregunta.
  - **Ficha → turno**: para los turnos de HOY sin teléfono cargado (parte del mismo cruce que ya hacía "Pacientes de hoy"), si la ficha coincidente sí tiene uno, se escribe en la descripción del evento de Calendar. Acción nueva `completar-telefono-turno` en `api/gestion/pacientes.js` (sin sumar ningún archivo — seguimos en 12/12 funciones serverless), con un re-chequeo defensivo de que el evento siga sin teléfono justo antes de escribir.
- **Botón "Volver a gestión" condicional y más prominente**: solo aparece si se entró a `/pacientes` desde `/gestion` (`document.referrer` incluye `/gestion`) en esa sesión de pestaña — persistido en `sessionStorage` para sobrevivir un F5. Si se entra directo por URL, no se muestra nada. Cuando se muestra, usa el mismo estilo de botón pill claro (`.btn-volver`) que ya se usó para los links de "Volver" de la vuelta anterior, en vez del link chico subrayado de antes.
- Probado de punta a punta con datos simulados en viewport de escritorio ancho (servidor estático local + `fetch` mockeado, sin credenciales de Google): sidebar con datos correctos (2 turnos hoy, 5 huecos libres, tarea de DNI duplicado), layout de 2 columnas visible tanto en la pantalla principal (sidebar + contenido) como dentro de la ficha (Datos del paciente | Financiero+Movimientos), autocompletado ficha→turno confirmado (llamada real a `completar-telefono-turno` con el teléfono correcto), autocompletado turno→ficha confirmado (campo se completa y se guarda solo al abrir la ficha), y el botón "Volver a gestión" apareciendo/persistiendo correctamente vía `sessionStorage`. **No probado contra producción real** — no hay `GESTION_KEY` en esta máquina, mismo motivo de siempre.

## 2026-08-12 — Obra social: causa raíz de las filas falsas + bug crítico de arranque

- **Causa raíz de las filas "FALSE"/vacías en la tabla de prestaciones**: escaneando los 206 pacientes reales, 30 tenían ~1983 filas cada uno con `tratamiento: "FALSE"` — un checkbox de Sheets mal aplicado (probablemente una plantilla vieja) sobre la columna Tratamiento, que devuelve el string `"FALSE"` en celdas sin completar. Fix genérico en `api/gestion/pacientes.js` (`celdaTextoLimpia()`): descarta cualquier valor booleano/`'TRUE'`/`'FALSE'` de Tratamiento y Código antes de decidir si una fila tiene datos reales. Confirmado contra un paciente real afectado ("un paciente"): antes del fix, 1983 filas falsas; después, tabla limpia.
- Confirmados de punta a punta contra ese mismo paciente real: la vista de obra social se abre separada de la ficha (ya no apilada debajo), y el checkbox de "Autorizado" se tilda/destilda con un clic sin abrir el form de edición.
- **Fix crítico: la app no arrancaba al recargar con una sesión ya logueada** (quedaba trabada en "Cargando pacientes…" para siempre). `arrancar()` se llamaba de forma síncrona con `gestionKey` ya en `sessionStorage`, antes de que el script terminara de declarar `patientListEl`/`duplicadosTimer` — temporal dead zone, `ReferenceError` real confirmado en consola. Fix: `queueMicrotask(arrancar)` en vez de la llamada directa. Bug preexistente de una vuelta anterior, no relacionado con el pedido de esta vuelta — encontrado por accidente al recargar para probar el fix de arriba.

## 2026-08-11 (cuarta vuelta) — Fichas de pacientes: acceso rápido "Pacientes de hoy" + botones de volver prominentes

- **Carrusel "Pacientes de hoy"**, arriba de todo en la pantalla principal de `/pacientes` (no mezclado con la lista/búsqueda de siempre, que queda intacta debajo): cruza los turnos de hoy (`api/gestion/turnos-dia.js`, misma `GESTION_KEY` que el resto del panel — no hizo falta ninguna ruta nueva) contra las fichas ya cargadas, con coincidencia **exacta** de nombre+apellido normalizado (mismo criterio best-effort que ya usaba el autocompletado de teléfono al crear paciente). Un turno de hoy sin ficha coincidente simplemente no aparece — no crea nada solo, no queda ningún vínculo permanente entre el turno y la ficha, es solo una ayuda de acceso rápido que se recalcula en cada carga y cada 2 minutos (junto con el resto del escaneo periódico ya existente). Cada chip (avatar con iniciales, nombre, hora en horario Argentina) abre la ficha con un solo toque. Sección oculta por completo si no hay ninguna coincidencia ese día.
- **Botón "Volver" prominente**: los 4 links de texto chico subrayado (`.volver-ficha`, entre ficha/duplicados/fusión/obra social) pasan a ser un botón pill claro y siempre visible arriba (`.btn-volver`, mismo estilo que `.copy-link-btn` de `/gestion`) — antes eran fáciles de pasar por alto.
- **Pasada de simplificación**: botones principales más grandes y con más peso visual (`+ Nuevo paciente`, "Crear ficha"/"Guardar"/"Cancelar" en los paneles, "+ Agregar movimiento"/"+ Agregar prestación"), e íconos de editar/anular de la tabla de movimientos con mejor tap target (26px→32px) — en respuesta a que el odontólogo lo sintió "más difícil" que la planilla vieja de Google Sheets, tanto para navegar (resuelto principalmente por el carrusel y los botones de volver) como para tocar los botones correctos en mobile.
- Probado de punta a punta con datos simulados (servidor estático local + `fetch`/`turnos-dia` mockeados): un turno con ficha coincidente aparece en el carrusel con la hora correcta en horario Argentina, un turno sin ficha coincidente no aparece, un bloqueo del día no aparece, el click en un chip abre la ficha directo, y "Volver a la lista" regresa al carrusel actualizado. **No probado contra producción real** — no hay `GESTION_KEY` ni credenciales de Google en esta máquina (mismo motivo de siempre).

## 2026-08-11 (tercera vuelta) — Fichas de pacientes: duplicados por DNI, mayúsculas automáticas, pulido UX

- **Detección de duplicados por DNI (único criterio, nunca nombre/apellido)**: al crear un paciente, si el DNI ya existe (chequeo local instantáneo contra la lista en memoria, más un chequeo server-side en `crearPaciente` como red de seguridad) se bloquea la creación y se muestra "Ya existe una ficha con este DNI" con botón "Abrir ficha". Cartel "❗ Hay fichas duplicadas" en la pantalla principal de `/pacientes`, recalculado en cada `listar` y también cada 2 minutos mientras hay sesión activa (se salta el ciclo si hay un panel abierto o el buscador tiene foco, mismo criterio que el auto-refresh de `/gestion`) — sin sumar ningún endpoint nuevo, ya que `listar` devuelve el DNI de cada ficha.
- **Fusión siempre manual, con confirmación explícita**: nueva vista "Fichas duplicadas" (agrupadas por DNI) → "Fusión" (comparación campo a campo de las dos fichas elegidas). Los campos donde ambas fichas coinciden o solo una tiene dato se resuelven solos; un dato contradictorio arranca **vacío y bloquea "Confirmar fusión"** hasta resolverlo a mano (click en uno de los dos valores, o escribir uno nuevo). Elegir qué ficha se mantiene es un paso aparte y también obligatorio. Recién con todo resuelto se pide una confirmación explícita (`confirmDialog`) antes de fusionar. Backend: acción nueva `fusionar` en `api/gestion/pacientes.js` — migra todos los movimientos y prestaciones de la ficha que se va a la que queda, escribe los campos ya resueltos, y manda la ficha vieja a la **papelera de Drive** (no borrado permanente).
- **Mayúsculas automáticas** en Nombre, Apellido, Localidad, Domicilio, Obra social, Plan y Tratamiento (ficha, "Plan de tratamiento" y descripción de movimientos) — transformación en vivo mientras se tipea (`conectarMayusculas()`, con manejo de la posición del cursor) y reforzada server-side (`CAMPOS_MAYUSCULAS`/`aMayusculas()` en `lib/pacientesSheet.js`, aplicado en `escribirCampoEnSheet`/`escribirMovimientoEnFila`/`escribirPrestacionEnFila`, así que también cubre el reintento de respaldos de emergencia). DNI, Nº de afiliado, teléfono y fecha de nacimiento quedan sin tocar (son campos numéricos/de identificación, no texto legible). Además, por criterio propio, se aplicó a Forma de pago y Código de prestación (texto corto de identificación, mismo espíritu).
- **Pulido de UX al nivel de `/gestion`**: transición de entrada compartida (`mostrarAnimado()`/`cambiarVista()`, fade + `translateY`, 200ms `ease`, mismo mecanismo que `mostrarCardAnimada()` de `/turnos`) para las 4 vistas (lista/ficha/duplicados/fusión) y los paneles que se despliegan (nuevo paciente, movimiento, prestación) — antes aparecían/desaparecían instantáneo con `.hidden`. Resaltado breve (`.row-highlight`, mismo patrón que `/gestion`) en la fila recién creada o recién fusionada al volver a la lista. Toast nuevo "✅ Fichas fusionadas".
- **Bug real encontrado y corregido durante las pruebas**: elegir "Mantener esta ficha" volvía a construir toda la tabla de comparación desde cero, perdiendo cualquier conflicto que la secretaria ya hubiera resuelto a mano. Se separó `renderFusion()` (arma la tabla una sola vez, al cargar las dos fichas) de `actualizarBotonesMantener()` (solo cambia el estado visual de los dos botones "Mantener esta", nunca reconstruye la tabla).
- Probado de punta a punta con datos simulados (servidor estático local + `fetch` mockeado, sin credenciales de Google en esta máquina): DNI duplicado al crear (cartel + "Abrir ficha" funcionando), mayúsculas en vivo, cartel de duplicados con datos reales del mock, flujo completo de revisión → comparación → resolución de 4 campos en conflicto → elegir "Mantener esta" → confirmación → fusión (payload final verificado campo por campo) → navegación a la ficha resultante ya fusionada. **No probado contra Drive/Sheets real** — no hay `GESTION_KEY` ni credenciales de Google en esta máquina. Tampoco se pudo revisar si hay duplicados reales entre los ~206 pacientes ya cargados en producción (pedido explícito del usuario) por el mismo motivo — queda pendiente que se revise desde el panel desplegado, donde el cartel nuevo debería mostrarlo solo si los hay.

## 2026-08-11 (segunda vuelta) — Fichas de pacientes: sección de obra social + movimiento simplificado

- Nueva sección **"Estado de prestación obra social"** dentro de la misma ficha (botón junto al nombre del paciente, scroll sin cambiar de URL): Obra social/Nº de afiliado/Plan compartidos y editables desde ahí o desde la sección principal (mismo dato, sincronizado al instante en los dos sentidos), más una tabla de prestaciones (Fecha/Tratamiento/Código/Autorizado) con CRUD propio. Layout real de la planilla respetado — L14/L15/L16 son fórmulas espejo de C11/C12/C13, nunca se escriben directo.
- **"Agregar movimiento" simplificado**: se sacó el selector manual de tipo — un solo formulario (Tratamiento/Pago) con un hint en vivo que muestra cómo se va a clasificar el movimiento según los montos cargados. "Carga histórica" quedó como botón aparte para registros con fecha vieja. Cero cambios de lógica financiera (saldo, anular, recálculo) — el "tipo" nunca se guardaba en la Sheet.
- Fix: `montoSheetANumero()` — el formulario "Editar movimiento" no precargaba Debe/Haber porque la API los devuelve formateados como moneda (`"$1.000,00"`) y un `<input type="number">` rechaza ese valor en silencio.
- Probado de punta a punta contra un paciente de prueba (sincronización bidireccional, prestación con checkbox real en la Sheet, las tres combinaciones de auto-detección, carga histórica, y regresión de Anular/recálculo de saldo) — ver `tasks.md` para el detalle completo.

## 2026-08-11 — Módulo de Fichas de pacientes (Fase 1)

- Módulo nuevo `/pacientes` + botón "Acceder a fichas" en `/gestion`. Arquitectura final: OAuth del odontólogo (no la cuenta de servicio) para Sheets/Drive, con scope `drive` completo (se probó primero con `drive.file` + Google Picker acotado a la carpeta "Pacientes", pero se confirmó que ese scope no da acceso a archivos preexistentes — solo a los que la app crea — así que se amplió). Endpoint único `api/gestion/pacientes.js` (límite de 12 funciones serverless). Ver `tasks.md` para el detalle completo de qué se probó.
- Fix: typo en la Picker API Key (`gestion/conectar-drive.html`) — una `l` minúscula en vez de `I` mayúscula causaba "The API developer key is invalid.".
- Fix: `api/gestion/pacientes.js` perdía errores reales detrás del mensaje genérico de Vercel por faltarle `await` en los `return` de las acciones (`crear`, `listar`, etc.) — el rechazo de la promesa se escapaba del `try/catch` del handler.
- Cambio de arquitectura: scope `drive.file` + Google Picker → scope `drive` completo. `gestion/conectar-drive.html` quedó con un solo paso ("Conectar con Google"), ya no hace falta elegir la carpeta.
- **Pruebas de punta a punta completadas contra producción real**: crear paciente con y sin autocompletado de teléfono, cargar movimientos "Tratamiento" y "Pago" (con "Forma de pago"), verificar sincronización con el Google Sheet real, y confirmar que el sistema detecta una edición hecha directo en el Sheet. Ver `tasks.md` para el detalle de cada prueba.

## 2026-08-07 (decimonovena vuelta, punto 1/4) — ícono del chatbot: robot 🤖

- Reemplaza el ícono de burbuja SVG del botón flotante (`.icon-chat`, en `index.html`, `turnos/index.html`, `gestion/index.html`) y el emoji del encabezado del panel (💬 en los dos públicos, ✨ en `/gestion`) por 🤖 en los tres. El ícono de cerrar (✕, cuando el panel está abierto) no se tocó — sigue siendo el SVG de una X, es un estado distinto (cerrar) y cambiarlo a robot no tendría sentido.
- Probado visualmente en producción en las 3 páginas: fab y encabezado con 🤖 en `index.html`, `/turnos` y `/gestion` (esta última con la `GESTION_KEY` real).

## 2026-08-07 (decimonovena vuelta, punto 2/4) — sacar el markdown crudo de las respuestas

- **System prompt**: `api/chat.js` y `api/gestion/asistente.js` ahora piden explícitamente texto plano conversacional, sin asteriscos para negrita, sin listas con guion/viñeta, sin numeración con "#" — en `asistente.js` se aclaró que los pasos numerados siguen yendo con "1.", "2." (texto plano), nunca con "-" ni "*".
- **Respaldo en el frontend** (los tres widgets): `formatearMensajeAsistente()` escapa el texto primero (nunca se inyecta HTML del modelo tal cual, se arma con reemplazos de regex controlados después de escapar — sin riesgo de XSS) y recién ahí reemplaza `**negrita**` por `<strong>` real y los guiones/asteriscos de lista al inicio de línea por una viñeta "• " — se usa `innerHTML` en vez de `textContent` solo para los mensajes del bot (los del usuario siguen con `textContent`, texto tal cual sin necesidad de formatear).
- Probado en producción (con una respuesta simulada, ya que la cuota gratis de Gemini estaba agotada por el testeo del día — ver más abajo): un mensaje con `**negrita**` y guiones de lista se vio con negrita real y viñetas "•", sin ningún asterisco/guion crudo, tanto en `/gestion` como en `/turnos`.

## 2026-08-07 (decimonovena vuelta, punto 3/4) — investigación del botón de enviar

- Reportado como "no anda tan bien". Probado en vivo contra producción: tap normal, doble click rápido (mouse) y doble Enter rápido (teclado) — en los tres casos se mandó un solo mensaje, un solo request a la API (el guard existente `if (!texto || asistenteEnviando) return`, seteado de forma síncrona antes de cualquier `await`, ya prevenía el doble envío). No se logró reproducir un envío duplicado real.
- Se aplicaron tres mejoras defensivas de todos modos, en los tres widgets: tap target del botón más grande (36px→40px, mejor puntería en mobile), `pointer-events: none` mientras está deshabilitado (además de `opacity`), y un guard `!e.isComposing` en el handler de `keydown` — con teclados predictivos/IME, confirmar una sugerencia de autocompletado también dispara un `keydown` con `key: 'Enter'`, lo que sin este chequeo enviaba el mensaje a mitad de escribir. Es un bug de categoría conocida y real, aunque no se logró reproducir el síntoma exacto que describió el usuario.
- La sospecha principal quedó en el punto 4 (ver abajo): el salto de layout del chat probablemente hacía que el botón pareciera "no responder" al tocarlo si el layout saltaba justo en ese momento.

## 2026-08-07 (decimonovena vuelta, punto 4/4) — animación inestable del chat ("sube y baja") + radio de `/gestion` rota

- **Causa real del salto de layout, medida con precisión** (no solo intuida): el indicador de "escribiendo" (los tres puntitos) vivía como hermano flex de `#asistente-messages`, así que cada vez que aparecía/desaparecía le robaba/devolvía espacio al `flex: 1` del contenedor de mensajes — confirmado con `ResizeObserver` + polling del `clientHeight`: 362px con los puntitos visibles → 378px al ocultarse, un salto de 16px en cada respuesta, combinado con el `scrollTop = scrollHeight` instantáneo (sin `behavior: smooth`).
- **Fix**: el indicador de "escribiendo" se movió adentro de `#asistente-messages` (como último hijo) en vez de vivir afuera — ahora aparecer/desaparecer solo agrega/saca alto del contenido *scrolleable* (`scrollHeight`), nunca del área visible (`clientHeight`), que queda constante. Los mensajes nuevos ahora se insertan con `insertBefore(el, asistenteTyping)` en vez de `appendChild` (así siempre quedan arriba de los puntitos mientras están visibles), y el scroll al fondo pasa a `scrollTo({behavior: 'smooth'})`.
- **En `/gestion` esto rompió el reset de la conversación al cerrar sesión**: `ocultarAsistente()` reseteaba con `asistenteMessages.innerHTML = <snapshot>`, que ahora recrearía el indicador de "escribiendo" como un nodo nuevo, dejando la referencia guardada en JS (`asistenteTyping`) apuntando a un elemento ya fuera del DOM. Se cambió a remover selectivamente todos los mensajes salvo el de bienvenida y el indicador (comparando referencias de nodo reales, no un snapshot de HTML).
- **Radio de `/gestion` "no reproduce nada" / "no deja cambiar de estación"**: no era un bug de reproducción en sí — el fundido de 3s+3s agregado en la vuelta anterior (a pedido explícito en su momento) hacía que, durante esos segundos, no pasara nada visible ni audible, lo que se sentía exactamente como "no responde". Se sacó el fundido: `reproducirEstacion()` ahora pausa la actual y arranca la nueva de una, sin transición.
- **Todo confirmado en producción con la `GESTION_KEY` real** (por primera vez en esta sesión se pudo loguear en `/gestion` para probar en vivo, no solo revisar código): la radio cambia de estación al instante — medido con `readyState`/`currentTime` del `<audio>` mismo, no solo mirando la UI — y pausa correctamente al tocar la que ya está sonando; el `clientHeight` del área de mensajes del chat se mantuvo constante (355px) antes y después de una respuesta simulada, sin el salto de 362↔378 de antes.
- **Nota sobre la cuota de Gemini**: durante el testeo de todo el día se agotó la cuota gratis de `gemini-3.6-flash` (error 429 "quota exceeded" en los logs de Vercel) — es un límite externo del plan gratuito por tanto uso en poco tiempo, no un bug de código. El fallback honesto (agregado en la vuelta anterior) se activó correctamente cada vez que pasó esto.

## 2026-08-07 (decimoctava vuelta, punto 1/7) — bug urgente: chatbot sin responder

- **Causa raíz encontrada en los logs de Vercel** (no adivinada): `Gemini API error 404 — "This model models/gemini-2.5-flash is no longer available to new users. Please update your code to use a newer model."`. Google restringió `gemini-2.5-flash` para API keys/proyectos nuevos (la key de este proyecto se creó después del corte), aunque el modelo sigue GA para keys viejas — de ahí que nunca se había notado hasta ahora. Se cambió `GEMINI_MODEL` a `gemini-3.6-flash` (modelo GA vigente, verificado contra la documentación oficial de Gemini) en `api/chat.js` y `api/gestion/asistente.js`.
- **Probado con una pregunta real contra producción** (pedido explícito, antes de dar nada por terminado): se reprodujo el bug primero ("hola, no puedo sacar un turno, me ayudás" en `/turnos` → "No se pudo consultar al asistente"), se desplegó el fix, y la misma pregunta respondió coherente ("¡Hola! Claro que sí, te ayudo a sacar tu turno sin problema. Para empezar, ¿qué día o en qué mes te gustaría venir?..."). El de `/gestion` recibió el mismo fix de código (mismo síntoma, misma causa) pero no se pudo probar en vivo — no hay `GESTION_KEY` en esta máquina para loguearse en el panel.

## 2026-08-07 (decimoctava vuelta, punto 2/7) — fallback honesto de WhatsApp si el asistente falla

- Los tres widgets de chat (`index.html`, `turnos/index.html`, `gestion/index.html`) reemplazan cualquier mensaje de error genérico ("No pude responder...", "No pude conectarme...") por un mensaje honesto fijo — "No puedo resolver tu consulta en este momento. Lo mejor es que te comuniques por WhatsApp." — con un botón real (ícono + texto, mismo SVG de WhatsApp que el resto del sitio) al WhatsApp del consultorio (`5403442457764` en los dos públicos, `WHATSAPP_CONSULTORIO` ya definido en `gestion/index.html`). Se aplica tanto si el backend responde `success: false` como si el `fetch` falla por red — nunca se inventa una respuesta ni se falla en silencio con solo un texto sin salida.
- Nueva clase `.asistente-fallback` (burbuja + botón) agregada en los tres lugares donde ya vivía el CSS de `.asistente-msg-bot` (`turnos/index.html`, `styles.css` para `index.html`, `gestion/index.html`).

## 2026-08-07 (decimoctava vuelta, puntos 3 y 4/7) — auto-scroll y animaciones de aparición en `/turnos`

- **Auto-scroll**: al elegir un día en el calendario, `slotsCard.scrollIntoView({behavior:'smooth', block:'start'})` se dispara junto con la animación de entrada de la tarjeta de horarios (no espera a que terminen de cargar); al elegir un horario, mismo `scrollIntoView` hacia `#form-card`.
- **Horarios**: cada botón de horario entra con `@keyframes slotEnter` (fade + `translateY(6px)→0`, 180ms) y un `animation-delay` mínimo por índice (`i * 18ms`, tope 200ms) — solo en la carga inicial de los horarios de un día (`renderSlots(slots, true)`); al re-renderizar por haber elegido un horario (`renderSlots(slots, false)`) no se repite la animación, para no generar un parpadeo en cada click.
- **Formulario**: nueva clase `.slide-down-reveal` (arranca en `translateY(-16px)`, opacity 0, y "baja" a su posición final) en vez de aparecer con `.enter-up` (que sube desde abajo) — da la sensación de estar oculto detrás de la sección de horarios y revelarse al bajar, disparado con el mismo `mostrarCardAnimada()` de siempre.
- **Probado en vivo en producción, de punta a punta**: reserva real (día 24/08, horario 11:30) — el scroll a horarios y el scroll al formulario funcionaron ambos, con la animación de entrada visible en las capturas intermedias.

## 2026-08-07 (decimoctava vuelta, punto 5/7) — radio de `/gestion` rediseñada como tarjeta

- **Se saca el ícono flotante chico** (botón circular abajo a la izquierda + panel popup) y se reemplaza por una tarjeta bien visible (`.radio-card`, fondo `var(--cream)` dentro del sidebar en desktop — después de "Tareas pendientes", antes del botón "Salir" — y tarjeta blanca propia debajo de `.mobile-summary` en mobile, mismo patrón de duplicación de DOM que ya usa el resumen del sidebar). Cada fila (`.radio-row`) muestra nombre + frecuencia y un ícono de play/pausa circular; las filas existen físicamente dos veces (desktop/mobile, mismo `data-idx`) y se actualizan todas juntas con un solo `renderRadioRows()`.
- **Lista final de 5 radios**: Radio Mitre (AM 790), La 100 (FM 99.9), Aspen (FM 102.3), Radio Rivadavia (AM 630) y **Jazz 24hs — Blackie FM** — reemplaza a FM Milenium, sacada a pedido explícito. El stream de Blackie se encontró inspeccionando `blackiefm.com.ar` (sitio no oficial, con banners publicitarios engañosos de "descarga" que se ignoraron) vía el elemento `<audio>` real de la página: `playerservices.streamtheworld.com/api/livestream-redirect/BLACKIE_89_1.mp3` — misma infraestructura StreamTheWorld que las otras 4, confirmada con `curl` (`icy-name: Blackie`, `icy-genre: Classic Jazz`, `content-type: audio/mpeg`).
- **Transición entre radios con fundido de 3s + 3s** (pedido explícito, "no cortar instantáneamente"): al cambiar de estación con algo sonando, `fadeVolumen()` baja el volumen de la actual de 1 a 0 en 3000ms (`requestAnimationFrame`), recién ahí pausa y cambia el `src`, y sube la nueva de 0 a 1 en otros 3000ms. Es un fundido **secuencial** con un solo `<audio>` compartido (no una superposición real de dos pistas sonando a la vez, que hubiera necesitado dos elementos `<audio>`) — coincide con la descripción pedida ("bajar... hasta silenciarla, y al reproducir la nueva, subir"). Pausar la estación que ya está sonando (sin cambiar de una a otra) sigue siendo instantáneo, no se pidió fundido para ese caso.
- El `<audio>` sigue viviendo fuera de `#app` (sin cambios en esa parte), así que el auto-refresh de 60s de la agenda no puede cortarlo.
- **No probado visualmente**: no hay `GESTION_KEY` en esta máquina para loguearse en `/gestion` — el código se revisó a fondo (URLs confirmadas por separado con `curl`) pero falta abrir el panel real y tocar la tarjeta. Ver `tasks.md`.

## 2026-08-07 (decimoctava vuelta, punto 6/7) — página propia `/turno` para el QR del ticket impreso

- **Nueva página `/turno/index.html`** (distinta de `/turnos`, que sigue siendo el flujo de reserva): logo, título "Detalles de tu turno" (nunca "Reservar turno"), un ícono de diente, el nombre del paciente grande, y la fecha/hora en un renglón dorado propio (`.lookup-fecha`) — deliberadamente sin el ✓ verde ni "Turno confirmado" de la pantalla de post-reserva, para que se sienta como una pantalla distinta aunque comparta paleta navy/dorado/crema.
- **Reusa `api/reservar.js` sin tocarlo** (`accion: 'obtener'`/`'mover'`/`'cancelar'`, mismo modelo de seguridad de siempre — conocer el `eventId` alcanza): la página es una versión recortada de `turnos/index.html` (calendario, horarios, reprogramar, cancelar, links de Apple/Google Calendar, toasts, diálogo de confirmación, todo duplicado tal cual porque no hay bundler para compartir código entre páginas, mismo criterio que `normalizarTelefonoWhatsApp()`) menos todo lo que no aplica acá: el formulario de datos de un turno nuevo, el cartel de bienvenida/confeti de paciente nuevo, y el selector de teléfono — esta página nunca crea un turno, solo consulta/mueve/cancela uno existente.
- **`gestion/index.html` actualizado**: el QR del ticket térmico (`abrirTicketPreview()`) ahora arma la URL con `/turno?eventId=...` en vez de `/turnos?eventId=...`. El punto de entrada viejo se dejó intacto en `turnos/index.html` (no se tocó) por compatibilidad con tickets ya impresos antes de este cambio.
- **Probado de punta a punta en producción** con un turno de prueba real: creado desde `/turnos` (nombre "TEST QR Verificacion", claramente marcado), reprogramado dos veces (para confirmar `accion: 'mover'`), consultado desde `/turno?eventId=...` (mostró nombre/fecha/hora correctos, con las 4 acciones), y cancelado desde ahí mismo (toast + pantalla "Turno cancelado"). Encontró un bug real preexistente en el camino — ver el punto siguiente.

## 2026-08-07 (decimoctava vuelta, bug real encontrado) — un turno cancelado podía seguir apareciendo como válido vía QR

- Al volver a consultar el mismo turno de prueba después de cancelarlo (para verificar el estado de error de `/turno`), **seguía devolviendo los datos como si el turno existiera** — nombre, fecha y hora completos, con los botones de Cambiar/Cancelar de nuevo. Confirmado en los logs de Vercel que el `events.delete` sí se había ejecutado (un segundo intento de cancelar tiró `GaxiosError: Resource has been deleted`), así que el problema estaba del lado de la consulta: `events.get` de Google Calendar no siempre tira error para un evento recién borrado — puede devolver el mismo recurso con `status: 'cancelled'` (un "tombstone") en vez de un 404 inmediato, y `obtenerPropio()` en `api/reservar.js` no chequeaba ese campo.
- **Fix**: `obtenerPropio()` ahora chequea `ev.status === 'cancelled'` y devuelve el mismo "no encontrado" que ya usaba el `catch` (`No encontramos ese turno. Puede que ya haya sido cancelado.`). Afecta también al punto de entrada viejo `/turnos?eventId=`, no solo a `/turno` nuevo, porque ambos comparten la misma función de backend.
- **Confirmado el fix en producción**: el mismo `eventId` del turno de prueba (ya cancelado) pasó de mostrar los datos completos a mostrar "No encontramos ese turno. Puede que ya haya sido cancelado." con el botón "Ir a reservar un turno".

## 2026-08-07 (decimoctava vuelta, punto 7/7) — impresión del ticket térmico estrictamente en blanco y negro

- El bloque `@media print` de `gestion/index.html` ya forzaba texto/fondos a negro puro/transparente sin sombra; se agregó `text-shadow: none !important` explícito (por las dudas) y, sobre todo, un filtro de alto contraste sobre el logo (`#ticket-print img { filter: grayscale(1) contrast(1000%) !important; }`) — es el único elemento del ticket con semitonos reales (el PNG tiene bordes con antialiasing, es decir píxeles gris intermedio en el borde de las letras/ícono). El QR ya se generaba con `colorDark`/`colorLight` puros (`#000000`/`#ffffff`, sin cambios) y no necesitaba este filtro.
- **No probado contra la impresora física HPRT TP585L** — no hay forma de interactuar con una impresora térmica real ni con el diálogo nativo de impresión del SO desde este entorno (mismo motivo que dejó pendiente la verificación del ticket en la vuelta anterior). Antes de confiar 100%, imprimir un ticket de prueba real y mirar especialmente el logo (el texto y el QR ya se sabía que salían bien).

## 2026-08-07 (decimoséptima vuelta, sección 2/2) — reproductor de `/gestion` con radios específicas

- Se reemplazaron las 3 radios genéricas del reproductor (Mitre/La 100/Metro) por 5 de las 7 pedidas: Radio Mitre, La 100, Aspen, FM Milenium (nombre correcto, no "Millennium") y Radio Rivadavia — **El Observador y streAM 950 se evaluaron y se sacaron a pedido explícito** (ver el detalle de por qué cada una no entraba limpio, más abajo).
- **URLs de streaming investigadas a mano para cada una** (inspección del código fuente/JS de cada sitio oficial + `curl` para confirmar que responden con audio real, no solo que la URL "existe"): Radio Mitre, La 100 y Radio Rivadavia corren sobre la misma infraestructura StreamTheWorld/Triton Digital que ya usaban los sitios oficiales (`radiomitre.com.ar`, `la100.cienradios.com`, `rivadavia.com.ar` — esta última tiene el widget `<td-player station="RIVADAVIA">` embebido, de ahí salió el nombre del mount); la de Aspen salió directo del archivo `fmaspen.js` que carga `fmaspen.com` (`const STREAM_URL = '...ASPENAAC.aac'`); la de FM Milenium (`fmmilenium.com.ar` es un sitio Wix que arma el reproductor en runtime, no extraíble con `curl` del HTML/JS estático) se encontró en una página de radio-addict.com que identificaba específicamente el stream de "FM Millenium 106.7" (`sonicpanel.hostradios.com`, con metadata de encoder real en las cabeceras HTTP, confirmando que es una transmisión en vivo genuina).
- **Por qué se evaluaron y se sacaron las otras dos** (quedó registrado por si en el futuro se retoman): **El Observador** no tiene un stream de solo audio — transmite en vivo por Kick.com (`https://player.kick.com/elobservador1079`, confirmado transmitiendo de verdad en la prueba). Se había armado un iframe chico del embed oficial como alternativa, pero se sacó de la lista a pedido explícito en esta misma vuelta. **streAM 950** (antes CNN Radio Argentina, renombrada 19/12/2025) no tiene ninguna fuente confiable: su sitio oficial (`stream950.com.ar`) está en modo "Próximamente" sin reproductor funcionando, y el dominio viejo `cnnradio.com.ar` redirige a una sección de CNN Español que da 404.
- El widget sigue viviendo fuera de `#app` (sin cambios en esa parte) — el auto-refresh de 60s no lo afecta, confirmado de nuevo en esta vuelta con audio real sonando (`readyState`, `currentTime` avanzando).
- Probado en vivo: Radio Mitre, La 100, Aspen, FM Milenium y Radio Rivadavia reproduciendo audio real (confirmado con `readyState`/`currentTime` del elemento `<audio>`, no solo "no tira error"); cambiar de una estación a otra corta la anterior correctamente. Sin errores de consola.

## 2026-08-07 (decimoséptima vuelta, sección 1/2) — ticket térmico 58mm en `/gestion`

- **Ícono de impresora en cada fila de turno/sobreturno** (agenda y resultados de búsqueda, no en bloqueos): abre una previsualización propia y compacta (`#ticket-modal-overlay`, mismo estilo navy/dorado del resto de `/gestion`) con el ticket exacto — logo real (`../assets/logo-horizontal.png`, el mismo archivo que ya usan `/turnos` y `/gestion`, no uno nuevo), nombre y apellido, día y hora, un QR real (librería `qrcodejs` vía CDN, sin backend nuevo) y "Consultas: WhatsApp" + el número del consultorio (`WHATSAPP_CONSULTORIO`, definido una sola vez en `gestion/index.html` — no hay bundler para compartir una constante entre archivos client-side, mismo criterio que `normalizarTelefonoWhatsApp()`).
- **Recién al tocar "Imprimir" dentro de esa previsualización** se llama a `window.print()` — el navegador muestra su cartel nativo de impresión ahí (restricción de seguridad de cualquier navegador, no evitable sin software adicional instalado en la máquina del consultorio, no es un bug). CSS `@media print` propio: oculta todo menos `#ticket-print`, `@page { size: 58mm auto; margin: 2mm }` (sintaxis estándar documentada para impresoras térmicas de este ancho), fuerza blanco y negro (`color:#000 !important`) sin depender de que la impresora interprete bien navy/dorado, ancho de contenido 48mm (área imprimible real de esta impresora, menor a los 58mm del papel).
- **El QR apunta a `/turnos?eventId=X`**, reusando tal cual la misma pantalla de "Cambiar día y horario / Cancelar turno" que ya existía para la confirmación posterior a la reserva — no se reconstruyó nada, solo se le sumó un punto de entrada nuevo por URL:
  - Backend: `api/reservar.js` suma `accion: 'obtener'` (consulta nombre/fecha/hora por `eventId`, mismo modelo de seguridad que mover/cancelar — conocer el id alcanza). Se evaluó el conteo de funciones antes: ya estábamos en 12/12, así que se fusionó en `reservar.js` en vez de sumar un archivo.
  - `obtener`/`cancelar` ahora también aceptan un `calendarId` opcional (whitelisteado contra `CALENDAR_ID`/`SOBRETURNOS_CALENDAR_ID`, nunca un valor arbitrario) para que el ticket de un **sobreturno** también tenga un QR funcional — el QR de un sobreturno manda `calendarId` y `tipo=sobreturno` en la URL. `mover` (reprogramar eligiendo día/horario) sigue fijo a `CALENDAR_ID` a propósito: el selector de `/turnos` es el calendario principal de 30 min, no tiene forma de mostrar disponibilidad de sobreturnos — **decisión de alcance deliberada**, así que "Cambiar día y horario" se oculta en la página del QR cuando el turno es un sobreturno (se puede seguir reprogramando desde `/gestion`, como siempre). Cancelar y "Agregar al calendario" sí funcionan igual para los dos tipos.
  - `turnos/index.html`: si la URL trae `?eventId=`, se oculta el calendario inicial, se consulta el turno y se muestra una tarjeta "Tu turno" + el mismo `post-actions-card` de siempre (con los links de Apple/Google Calendar ya armados con la fecha/hora real). Si el turno no existe más (cancelado), tarjeta de error amigable en vez de romper.
- **Bug preexistente encontrado y corregido de paso** (no introducido en esta vuelta, pero se topó de lleno probando el flujo de cancelar desde el QR): la pantalla "Turno cancelado" de `/turnos` nunca le agregaba la clase `.card-visible` que necesita para dejar de estar en `opacity:0` — quedaba invisible después de cancelar un turno, tanto viniendo del QR como del flujo normal post-reserva. Se arregló reusando `mostrarCardAnimada()`, igual que el resto de las pantallas de éxito.
- Probado en vivo con servidor estático local y un mock de `/api/gestion/turnos-dia` (un turno + un sobreturno) y `/api/reservar` (`obtener`/`cancelar`/`mover`): previsualización con datos reales del ticket, `window.print()` confirmado disparando el diálogo nativo del navegador (sin errores de consola), QR decodificado navegando manualmente a la URL que codifica — funciona para turno normal (con las 4 acciones), sobreturno (sin "Cambiar día y horario"), y turno inexistente (mensaje de error). Flujo completo de cancelación probado de punta a punta (incluye la corrección del bug de arriba). **No probado contra la impresora física HPRT TP585L ni verificado que el navegador respete `@page size` en el diálogo nativo real** (no soy capaz de interactuar con diálogos nativos del SO desde este entorno) — antes de confiar 100%, imprimir un ticket de prueba real y confirmar que sale a 58mm con el contenido completo legible.

## 2026-08-06 (decimosexta vuelta, sección 4/4) — radio en vivo en `/gestion`

- Botón flotante discreto abajo a la izquierda (el asistente ya ocupa abajo a la derecha) que despliega un panel chico con 3 radios argentinas conocidas — Radio Mitre (AM790), La 100 (FM99.9) y Metro (FM95.1), todas vía el servicio público de streaming StreamTheWorld — con play/pausa por estación (tocar la que está sonando la pausa, tocar otra cambia y reproduce).
- **Requisito clave del pedido**: el auto-refresh de 60s no puede cortar el audio. Se resolvió estructuralmente — `#radio-widget` y el `<audio>` viven como hermanos de `#app` en el HTML (mismo lugar que el asistente, los toasts y los diálogos de confirmación), así que ningún re-render de la agenda o el sidebar (que solo tocan elementos puntuales *dentro* de `#app`) puede tocarlos, ni por accidente. Al cerrar sesión, la radio se pausa y el widget se oculta (no queda sonando después de salir).
- Las 3 URLs de streaming se verificaron reales y activas en este momento (no son un dato inventado): se confirmó con `curl` que las tres responden `200 OK` con audio real detrás del redirect de StreamTheWorld.
- Probado en vivo en el navegador real (no con mock, ya que es un stream externo real): se reprodujo Radio Mitre de verdad — confirmado con `readyState: 4`, `paused: false` y `currentTime` avanzando en el elemento `<audio>`. Se dejó sonando más de 60 segundos reales (pasando el ciclo real del auto-refresh del panel) y **el audio siguió sin cortarse ni un instante**, confirmando en vivo (no solo por inspección de código) que el requisito clave quedó cumplido. Layout revisado en mobile — el botón no choca con el del asistente.

## 2026-08-06 (decimosexta vuelta, sección 3/4) — chatbot público con Gemini (web + `/turnos`)

- **Refactor previo (sin cambio de comportamiento)**: se extrajo la lógica de disponibilidad y creación de turnos a `lib/googleCalendar.js` — `getDisponibilidadMes()`, `getHorariosLibresDia()` y `crearTurno()` — para que el chatbot la reuse sin duplicar código, tal como pedía el encargo. `api/reservar.js` ahora llama a `crearTurno()` en vez de tener la lógica inline.
- **Fusión de endpoints para no superar el límite de 12 funciones serverless**: `api/disponibilidad-mes.js` + `api/horarios-dia.js` se fusionaron en `api/disponibilidad.js` (sin `modo` = disponibilidad del mes, `?modo=dia` = horarios de un día — mismo patrón que `api/gestion/buscar.js`). Se actualizaron los 5 call sites (`gestion/index.html` x3, `turnos/index.html` x2). Esto liberó el cupo para sumar `api/chat.js` sin pasar de 12 — **el proyecto queda en 12 de 12, sin margen** (ver `CLAUDE.md`).
- **Backend nuevo `api/chat.js`** (público, sin `GESTION_KEY`): usa Gemini (`gemini-2.5-flash`) con **function calling** — el modelo puede llamar a `consultar_dias_disponibles`, `consultar_horarios` y `crear_turno`, ejecutadas server-side reusando las funciones de `lib/googleCalendar.js` (nunca se reimplementa el cálculo de horarios ni la creación del turno). Loop de hasta 6 idas y vueltas de function-calling por pregunta antes de devolver la respuesta final en texto.
  - System prompt fijo con los datos reales del consultorio (horarios de `WEEKLY_SCHEDULE`, tratamientos de la home, los dos números de WhatsApp) y reglas explícitas: puede ayudar con tratamientos/horarios/dirección/WhatsApp, guiar la elección de día y horario (siempre consultando disponibilidad real, nunca inventada) y completar una reserva de punta a punta conversando. No puede revelar `GESTION_KEY`, ni datos de otros pacientes o turnos.
  - **Teléfono en la reserva por chat**: se le pide siempre con código de país explícito (ej. "+54 9 3442 123456") — si el modelo intenta crear el turno con un número sin "+", la función `crear_turno` lo rechaza y le pide al modelo que insista pidiendo el código de país, en vez de adivinar Argentina (mismo criterio que el resto del sitio, ver `decisions.md`). **Decisión de alcance deliberada**: no se construyó un selector de país embebido dentro del chat (como el que ya existe en los formularios con `intl-tel-input`) — hubiera sumado bastante complejidad extra a una sección ya grande. Queda anotado como posible mejora futura si se quiere el mismo nivel de validación visual que el formulario clásico.
  - **Tope de mensajes**: 30 mensajes por conversación (el cliente manda el historial completo en cada request, sin sesión server-side) — al llegar al límite, no se llama más a Gemini y se sugiere usar el formulario o WhatsApp.
- **Frontend**: ventana de chat flotante en `index.html` y `turnos/index.html`, mismo estilo navy/dorado y mismas animaciones que el resto del sitio. En `index.html` el botón queda apilado arriba del botón flotante de WhatsApp que ya existía. Si la reserva por chat es de un paciente nuevo, aparece dentro del chat un cartel de bienvenida (logo + "¡Bienvenido/a!" con el mismo rebote sutil que ya existía) más la ráfaga de confeti — en vez de duplicar toda la pantalla de éxito aparte del formulario clásico (que no existe en la home), se armó como una tarjeta dentro de la conversación. En `/turnos`, además, si el chat crea un turno se refresca el calendario visible para que ese horario deje de aparecer libre.
- **Animación de mensajes estilo iMessage**: cada burbuja aparece con un rebote/deslizamiento sutil (crece desde su propia esquina, `cubic-bezier` con overshoot, ~320ms) — aplicado en los tres chats: el nuevo widget de `index.html`, el de `/turnos`, y también el que ya existía en `/gestion` (se le agregó la misma animación, sin tocar su lógica).
- Probado en vivo con servidor estático local y un mock de `/api/chat` (sin `GEMINI_API_KEY` real en esta máquina): en `index.html` y en `/turnos`, una pregunta normal (horarios), una reserva simulada de paciente nuevo (cartel de bienvenida + confeti, sin errores de consola) y una pregunta sobre información sensible (rechazo correcto, sin revelar nada). En `/turnos` se confirmó además que el calendario de fondo se refresca sin romperse después de una reserva por chat. Layout revisado en mobile (375px) en ambas páginas. El chat de `/gestion` se volvió a probar con el mock existente para confirmar que la animación nueva no rompió nada. **No probado contra la API real de Gemini ni contra Google Calendar en producción** — la reserva conversacional de punta a punta (incluyendo el function-calling real de Gemini eligiendo cuándo llamar a cada herramienta) es lo más importante para confirmar en producción antes de darlo por terminado al 100%.

## 2026-08-06 (decimosexta vuelta, sección 2/4) — botones "copiar link" en `/gestion`

- Debajo del bloque "Hola, Ayelen" (sidebar desktop y `.mobile-summary` en mobile), dos botones pill: "🔗 Copiar link de turnos" (`/turnos`) y "🔗 Copiar link de la web" (`/`), mismo estilo neutro (borde `--line`, hover dorado) que el resto de los controles chicos del sidebar.
- `copiarLink()` usa `navigator.clipboard.writeText()` con un fallback a `document.execCommand('copy')` (textarea oculto) para navegadores/contextos donde la Clipboard API no esté disponible o el permiso quede denegado. Toast "✅ Link copiado" al confirmar, mensaje de error si falla.
- Probado en vivo con un click real de usuario (no sintético — la Clipboard API rechaza clicks disparados por JS sin gesto real, comportamiento esperado del navegador, no un bug): el link se copia y el toast aparece, tanto en el sidebar desktop como en la versión mobile (375px). No probado contra producción (HTTPS de Vercel), pero la API se comporta igual o mejor ahí que en `http://127.0.0.1` local.

## 2026-08-06 (decimosexta vuelta, sección 1/4) — animaciones en `/turnos`

- **Cambio de mes**: el grid de días se desliza sutilmente (16px + fade, 180ms) hacia el lado del que "sale" mientras el mes nuevo entra desde el lado opuesto — mismo mecanismo reusado (`slideCalendarGrid()`) para el cambio de mes y para reseleccionar un día distinto dentro del mismo mes (dirección según si el nuevo día es cronológicamente posterior o anterior al que estaba elegido).
- **Despliegue de horarios**: el panel de horarios (`#slots-card`) ahora entra con el mismo fade + deslizamiento sutil hacia abajo que ya usan las pantallas de éxito (`mostrarCardAnimada()`, reutilizada tal cual, sin duplicar lógica), re-disparado cada vez que se abre o se cambia de día.
- **Logo más chico / encabezado más protagonista**: `.brand img` 340px→280px, `.brand .tagline` ("Reservá tu turno") 22px→27px.
- **Auditoría de botones**: todos ya tenían feedback al tocar vía la regla genérica `button:active` + varios `:hover` específicos (WhatsApp, slots, día, calendario, post-acciones). Único hueco encontrado: los botones del diálogo de cancelar turno no tenían hover — se agregó `.confirm-actions button:hover { filter: brightness(1.06); }`.
- **Confeti de paciente nuevo**: 42 → 58 piezas (ya se había subido una vez de 26 a 42).
- Probado en vivo con servidor estático local y un mock de `/api/disponibilidad-mes`, `/api/horarios-dia` y `/api/reservar`: cambio de mes (adelante y atrás) con slide visible, selección de día distinto dentro del mismo mes con slide, panel de horarios entrando con el fade+slide en ambos casos, formulario y confirmación de turno "paciente nuevo" completos sin errores de consola. El logo/encabezado se ven bien proporcionados en la captura. No probado contra el Calendar real en producción.

## 2026-08-06 (decimoquinta vuelta) — asistente de ayuda con IA (Gemini) en `/gestion`

- **Ventana de chat flotante en `/gestion`**: botón circular navy abajo a la derecha (visible en desktop y mobile, con `env(safe-area-inset-bottom)` para no chocar con el home indicator de iOS) que abre/cierra un panel de chat con el mismo estilo navy/dorado y las mismas transiciones sutiles (fade + scale, mismo timing que `confirm-overlay`) que el resto del panel. Solo visible después del login — se oculta y reinicia la conversación al salir o si el server devuelve 401 (mismo `onUnauthorized()` que ya usa el resto de `/gestion`).
- **Backend nuevo**: `api/gestion/asistente.js` (antes de crearlo se contaron las funciones existentes bajo `api/`: 11 de 12 — con este nuevo archivo quedan **12 de 12, sin margen para sumar otra función** sin fusionar algo primero). Valida `GESTION_KEY` igual que el resto de `/api/gestion/*`, arma el pedido a Gemini (`gemini-2.5-flash`, REST `generateContent`) con un `system_instruction` fijo (contexto completo de qué hace el panel, pedido explícitamente por el usuario) más el historial de la conversación (recortado a los últimos 10 turnos) que manda el cliente en cada request, y devuelve `{ success, respuesta }`. La `GEMINI_API_KEY` se usa solo server-side (`process.env`), nunca llega al frontend.
- El historial de la conversación vive solo en memoria del cliente durante esa carga de página (mismo patrón que el resto de `/gestion` — nada de `localStorage`), se manda de vuelta al backend en cada pregunta para que el asistente tenga contexto de los mensajes anteriores, y se reinicia al cerrar sesión.
- Probado en vivo con servidor estático local y un mock de `/api/gestion/asistente` (sin `GEMINI_API_KEY` real disponible en esta máquina, igual que con las credenciales de Google en el resto del proyecto): las 3 preguntas típicas pedidas ("¿cómo bloqueo un feriado?", "¿cómo edito el teléfono de un paciente?", "¿cómo cargo un sobreturno?") responden con pasos numerados y se ven bien alineadas (burbuja navy a la derecha para la secretaria, burbuja blanca a la izquierda para el asistente, con scroll automático); una pregunta fuera de tema ("¿qué clima hace hoy?") dispara la respuesta de rechazo amable. Probado también el toggle abrir/cerrar y el layout en viewport mobile (390px) — el botón y el panel se ven bien en ambos tamaños. **No probado contra la API real de Gemini en producción** (la clave está en Vercel, no en esta máquina) — antes de confiar 100%, hacer una prueba real desde el panel desplegado.
- Nota de UX encontrada en el camino: el envío con la tecla Enter se implementó con un listener explícito de `keydown` en el input (mismo patrón ya usado en `keyInput` del login y en los buscadores), en vez de depender solo del envío implícito del `<form>` al tocar Enter — más consistente con el resto del código, que evita ese comportamiento nativo. El envío con el botón funciona sin problema en cualquier caso.

## 2026-08-06 (decimocuarta vuelta) — sección "Horarios de atención" en la home

- Nueva sección en `index.html`, entre el bloque de botones/WhatsApp/dirección y "Tratamientos": horarios reales tomados de `WEEKLY_SCHEDULE` (`lib/googleCalendar.js`), día por día en una tarjeta con el estilo navy/dorado del resto del sitio, más una frase invitando a acercarse presencialmente en esos horarios.

## 2026-08-06 (decimotercera vuelta) — toasts al cancelar/reprogramar en `/turnos`

- `/turnos` no tenía ningún componente de toast — se copió tal cual (mismo CSS `#toast-container`/`.toast`, misma función `toast()`) el que ya usa `/gestion`, sin inventar uno nuevo. "✅ Turno cancelado correctamente" al eliminar el turno desde la pantalla de confirmación, "✅ Turno modificado correctamente" al cambiar día/horario.

## 2026-08-06 (duodécima vuelta) — más confeti, saltear fin de semana al navegar, editar nombre al mover un turno

- Confeti de bienvenida (`/turnos`, paciente nuevo): 26→42 piezas, duración ~1.1-1.9s (antes ~0.9-1.5s), sigue sutil y se limpia sola.
- `/gestion`: las flechas de día en día ahora saltean sábado y domingo (`cambiarDia()`, solo en vista Día) — de un viernes va directo al lunes siguiente y viceversa, no toca la navegación por semana.
- `/gestion`: "Mover" (turnos y sobreturnos) ahora permite corregir Nombre/Apellido además de fecha/horario/motivo — `evento.js` actualiza el título del evento (`"Nombre Apellido"`) si vienen esos campos en el body.

## 2026-08-06 (undécima vuelta) — migración de motivo corrida en producción, bug de reversión encontrado y corregido en la misma vuelta

- Se disparó `migrar-motivo-titulo.js` contra producción: 45 eventos migrados en ambos calendarios. Caso puntual "Nombre Apellido (se le salio brackets)" confirmado: título limpio + `Motivo: se le salio brackets`. **3 de los 45 quedaron mal** (patrón viejo `"Turnos (Nombre)"` de Apps Script, no `"Nombre (motivo)"` — el regex los interpretó al revés y dejó "Turnos" de título con el nombre real del paciente en `Motivo:`). Se agregó un modo de reversión puntual por `eventId` al mismo script, se corrió una vez, se confirmaron los 3 corregidos, y se borró el script del repo (de vuelta a 11/12 funciones serverless).

## 2026-08-06 (décima vuelta) — 5 arreglos en `/gestion`: ícono, sidebar, auto-refresh, bug de "Reorganizar turnos" y migración de motivo

- Ícono de cancelar turno: emoji 🗑 → tacho de contorno SVG. Sidebar de desktop ensanchado (340px→390px) para que las tareas no se corten en dos líneas. Auto-refresh de la agenda cada 60s, se salta el ciclo si hay algo abierto/con foco. **Fix real**: `buscar.js?modo=tareas` limitaba la detección de bloqueos a 14 días (igual que "Agregar teléfono"), por eso "Reorganizar turnos" no aparecía para un bloqueo cargado con más anticipación (ej. 16 de noviembre bloqueado hoy) — ahora esa ventana es de 120 días (igual que `proximo-bloqueo.js`), sin tocar los 14 días de "Agregar teléfono". Sumado `api/gestion/migrar-motivo-titulo.js` (script de un solo uso, sin correr todavía — necesita disparo manual con credenciales que no hay en esta máquina, ver `tasks.md`) para rescatar el motivo de sobreturnos viejos con título `"Nombre (motivo)"`.

## 2026-08-06 (décima vuelta) — fix: autocompletar teléfono mostraba España en vez de Argentina

- `buscar.js?modo=telefono` y `?modo=pacientes` ahora también devuelven `telefonoVerificado`; el autocompletado en "Nuevo turno"/"Nuevo sobreturno" (`setNumeroAutocompletado()`) antepone "+" solo si el teléfono está verificado, igual que ya hacía "Editar tel." — antes le anteponía "+" a ciegas a números legados sin código de país, y `+344XXXXXXX` se confundía con España. Probado en vivo: paciente con teléfono legado (`344XXXXXXX`, sin verificar) autocompleta correcto como 🇦🇷 +54, y uno verificado (`549344XXXXXXX`) también.

## 2026-08-06 (novena vuelta) — pantalla de confirmación de `/turnos`: resaltado, calendario, animaciones y confeti

- **Texto de confirmación resaltado**: "Turno confirmado para..."/"Turno reprogramado para..." ahora se ve más grande, en negrita y en verde `--confirmado` (`#4F9A3C`, variable nueva) en vez del gris genérico. Aplica igual en las tres pantallas de éxito que comparten el mismo mensaje (paciente nuevo, recurrente, reprogramado).
- **"Agregar al calendario" dividido en dos botones**: el botón único forzaba la descarga del `.ics` (atributo `download`), que en iPhone manda a la app Archivos en vez de abrir Calendar. Ahora "Agregar a Apple Calendar" navega directo al blob sin `download` (`Content-Type: text/calendar`), y se sumó "Agregar a Google Calendar" (link directo a `calendar.google.com/calendar/render`, sin archivo de por medio). **El comportamiento de Apple Calendar en iPhone real no se pudo verificar** — esta máquina no tiene Xcode completo (solo Command Line Tools), sin Simulador de iOS disponible, y sin iPhone físico a mano. Publicado igual con el consentimiento del usuario, a la espera de que lo pruebe en su iPhone; si "Agregar a Apple Calendar" sigue yendo a Archivos, hay que sacarlo y dejar solo Google Calendar (ver `tasks.md`, `decisions.md`).
- **Transición de entrada más suave** (fade + leve movimiento, 220ms `ease`) al pasar del formulario a la pantalla de éxito, en vez del aparecer/desaparecer instantáneo.
- **"¡Bienvenido/a!" con rebote sutil** (zoom-in con overshoot vía curva `easeOutBack`) para paciente nuevo.
- **Confeti corto (colores navy/dorado/blanco)** para paciente nuevo, ~1-1.5s, sin bloquear los botones.
- Probado en vivo con datos simulados (servidor estático local + `fetch` mockeado, sin credenciales de Google en esta máquina): los 4 puntos verificables en navegador confirmados (texto resaltado, transición de entrada, rebote de "¡Bienvenido/a!", confeti) con capturas de pantalla y verificación de código (`getAnimations()`, conteo de piezas de confeti, `href` de ambos links de calendario con fechas UTC correctas). El punto del comportamiento en iPhone real queda pendiente de que el usuario lo pruebe.

## 2026-08-06 (octava vuelta) — resumen compacto en mobile, modal de tareas y destacado "urgente"

- **`/gestion`**: el bloque de saludo + turnos hoy + huecos libres, que antes solo existía en el sidebar de desktop (≥1000px), ahora también se ve en mobile — `.mobile-summary`, una franja horizontal compacta arriba de la agenda, con la misma identidad visual (mismos títulos, colores y tipografía del sidebar), no una columna lateral completa. Desktop no se tocó.
- **Botón "Tareas pendientes (N)"** en ese bloque compacto (oculto si no hay tareas): abre un modal (`#tasks-modal-overlay`, mismo estilo que `confirmDialog()`) con la lista COMPLETA de tareas — mismo contenido, mismo orden de prioridad y mismos botones de acción que el sidebar de desktop, pero sin el tope de 6 que tiene ahí. Se cierra con el botón ✕, clickeando el fondo, o automáticamente al tocar la acción de una tarea (antes de navegar).
- **Destacado visual "urgente" para "Reorganizar turnos"**: recuadro con fondo rojo suave (`rgba(193,68,55,.07)`, deliberadamente no saturado) + ícono ❗, tanto en el sidebar de desktop como en el modal de mobile — para que se note que hay que resolverlas antes que "Agregar teléfono" (que queda con el estilo neutro de siempre). Renderizado con un helper compartido (`renderTaskItemHtml()`) para que ambos lugares se vean idénticos.
- Ajuste chico encontrado en el camino: el título "Reorganizar turnos del [fecha]" se truncaba con "…" en el sidebar angosto de desktop (heredaba el `white-space:nowrap` pensado para nombres de pacientes) — se corrigió para que haga wrap a dos líneas.
- Probado en vivo con datos simulados (servidor estático local + `fetch` mockeado, sin credenciales de Google en esta máquina) en viewport mobile (375×812) y desktop (800×450): bloque compacto completo y prolijo, botón con el conteo correcto, modal con las 3 tareas en el orden correcto y el destacado rojo en las 2 de "Reorganizar turnos", navegación y cierre del modal funcionando, y el sidebar de desktop sin cambios salvo el destacado rojo. No probado contra el Calendar real en producción.

## 2026-08-06 (séptima vuelta) — "Reorganizar turnos" cubre horarios parciales y va siempre primero

- **`api/gestion/buscar.js` (`?modo=tareas`)**: la tarea que antes solo se generaba para días bloqueados por completo ahora también se genera para bloqueos de rango horario puntual (`bloquear-horario.js`). Una tarea POR CADA bloqueo (no por día): si un mismo día tiene dos bloqueos con turnos superpuestos, son dos tareas separadas. El solapamiento se calcula con los límites reales del bloqueo (`eventBounds`) contra los turnos/sobreturnos reales, no por "mismo día calendario" — un turno fuera del rango horario bloqueado no genera tarea. El campo de la respuesta se renombró de `diasBloqueados` a `reorganizar`.
- **`/gestion`**: texto de la tarea unificado a "Reorganizar turnos del [fecha]" (antes "Mover N turnos", solo para días completos), con la cantidad de turnos afectados como detalle. Las tareas de "Reorganizar turnos" ahora aparecen siempre primero en la lista del sidebar, antes que las de "Agregar teléfono" — antes se mezclaban todas cronológicamente por fecha.
- Probado en vivo con datos simulados (servidor estático local + `fetch` mockeado, sin credenciales de Google en esta máquina): bloqueo de día completo con 2 turnos, bloqueo de horario parcial (14–16h) con 1 turno adentro y 1 turno afuera el mismo día (cuenta bien solo el que se solapa), y el orden de prioridad en el sidebar con tres tareas de fechas intercaladas. No probado contra el Calendar real en producción.

## 2026-08-06 (sexta vuelta) — botón cancelar en "Agregar/Editar teléfono" de `/gestion`

- **`/gestion`**: el editor inline de teléfono (fila de la agenda, "Agregar teléfono"/"Editar tel.") ahora muestra dos botones junto al input: ✕ (Cancelar) y ✓ (Guardar). Antes solo existía ✓, sin forma de cerrar el editor sin guardar. ✕ no llama al backend — descarta la instancia de `intl-tel-input` de esa fila y vuelve a renderizar la agenda desde `agendaItems` (que no se modificó), así la fila queda exactamente como estaba: con su teléfono anterior si tenía uno, o vacía si no tenía ninguno.
- El selector de país con bandera + buscador (`intl-tel-input`) para este campo específico ya estaba implementado (ver "segunda vuelta" más abajo) — no fue necesario tocarlo, solo se verificó que sigue precargando bien el país a partir del número guardado (E.164 con `+` para teléfonos verificados, texto tal cual para legados).
- Probado en vivo con servidor estático local y `fetch` mockeado (sin credenciales de Google en esta máquina): (1) editar el teléfono de un turno que ya tenía uno cargado, cambiar el valor, cancelar con ✕ — el teléfono y el link de WhatsApp quedan intactos, sin ningún request a `agregar-telefono`; (2) agregar teléfono a un turno sin ninguno, escribir un número, cancelar con ✕ — vuelve a "+ Agregar teléfono" vacío, sin request. También se re-confirmó que "Guardar" (✓) sigue guardando bien (toast, resaltado de fila, botón de WhatsApp actualizado). No probado contra el Calendar real en producción.

## 2026-08-06 (quinta vuelta) — ítems 5/6/8 del pedido grande + mejoras de `/gestion`

- **`/turnos`**: después de confirmar un turno, tres acciones nuevas en la pantalla de éxito — "Agregar al calendario" (`.ics` generado en el cliente, sin librerías), "Cambiar día y horario" (reutiliza el calendario/horarios ya visible, sin repetir nombre/teléfono/motivo) y "Cancelar turno" (diálogo de confirmación propio). Alcance acotado a propósito respecto de lo que decía `tasks.md`: sin login, sin link persistente para volver más tarde — el `eventId` vive solo en memoria durante esa carga de página. `reservar.js` (público) suma `accion: 'mover'|'cancelar'`. Ver `decisions.md`.
- **`/gestion`**: buscador reposicionado arriba del sidebar (debajo de saludo/fecha); se saca el botón "Volver a la agenda" — vaciar el campo vuelve solo a la agenda. "Nuevo turno" suma la casilla "Paciente nuevo" (igual que `/turnos`) — `crear-turno.js` ahora acepta `esNuevo`.
- **Toasts + diálogo de confirmación propio en `/gestion`**: 4 toasts (turno creado/reprogramado/eliminado, cambios guardados), `confirm()` nativo reemplazado en cancelar turno ("Eliminar turno") y desbloquear día. Editar teléfono y cancelar turno ya no vuelven a pedir el día completo al servidor — actualizan la agenda en memoria y re-renderizan local (sin el parpadeo de "Cargando..."), con resaltado breve en la fila creada/reprogramada. `agregar-telefono.js` ahora devuelve el teléfono guardado para poder hacer ese parcheo.
- **Pulido visual en las 3 páginas**: transiciones consistentes (150–250ms, misma curva) en botones/tarjetas/inputs — hover, click (`scale(0.96)` al tocar), foco. Fade-in sutil al abrir `/gestion`. No es el efecto "Liquid Glass" (ítem 7, sigue pendiente) — es un pase de microinteracciones aparte.
- Probado con datos simulados (sin credenciales de Google en esta máquina): los 3 flujos de `/turnos` (agregar calendario, reprogramar, cancelar) y los de `/gestion` (buscador, nuevo turno con paciente nuevo, editar teléfono sin parpadeo, cancelar con diálogo propio). Falta la prueba contra el Calendar real en producción — ver `tasks.md`.

## 2026-08-06 (cuarta vuelta) — tres correcciones sobre teléfonos y lista de tareas

- **Badge de la fila corregido**: pasó de "cualquier teléfono sin `Teléfono verificado: Sí`" a **"⚠ Tel. inválido"**, mostrado únicamente cuando el teléfono guardado no pasa la validación real de formato (mismo chequeo que arma el link de `wa.me`). Un teléfono legado sin la marca pero con formato válido ya no se marca — el criterio anterior era demasiado agresivo. `Teléfono verificado`/`extraerTelefonoVerificado()` se siguen usando, pero solo para decidir el prellenado del selector de país al editar (no para el badge).
- **Lista de tareas del sidebar corregida**: se sacó la categoría "confirmar teléfono a revisar" (quedaba redundante con el badge). Ahora son exactamente dos categorías: "Agregar teléfono" (turnos sin ningún teléfono cargado) y **"Mover N turnos" (nueva)**: días bloqueados por completo (con "Bloquear un día completo") que todavía tienen turnos/sobreturnos asignados, con botón "Ir al día" que navega ahí para reubicarlos con las acciones que ya existen en la agenda. Backend: el modo `buscar.js?modo=tareas-telefono` se renombró a `?modo=tareas` y devuelve `{ sinTelefono, diasBloqueados }`.
- **Emoji sacados del mensaje precargado de WhatsApp** (`mensajeRecordatorio()`, antes tenía 😊🦷): comprobado empíricamente que `wa.me`/`api.whatsapp.com` los reemplaza por el carácter de reemplazo Unicode "�" — la corrupción ya está en el `href` que arma la propia página de WhatsApp hacia `web.whatsapp.com`, antes de llegar al chat. No era un problema de nuestro `encodeURIComponent` (se verificó que codifica bien, y que el archivo fuente no tiene mojibake). Se probó con 5 emoji distintos (BMP y astral), los cinco fallan igual — no es un caso puntual de un emoji raro.
- Las tres correcciones probadas en vivo con datos simulados (sin credenciales de Google en esta máquina). Ver `decisions.md` para el detalle de cada una.

## 2026-08-06 (tercera vuelta) — lista de tareas inteligente en el sidebar

- **Implementado el ítem 3 del pedido grande del 2026-08-06**, que había quedado pendiente: sección "Tareas pendientes" en el sidebar de `/gestion`, debajo del resumen del día. Dos tipos de tarea generadas de datos reales (nada hardcodeado): "Confirmar teléfono" (mismo criterio que el badge `⚠ Tel. a revisar`) y "Agregar teléfono" (turnos sin ninguna línea de teléfono), para turnos/sobreturnos de hoy en adelante (14 días, sin bloqueos).
- Backend: nuevo modo `buscar.js?modo=tareas-telefono` (se fusionó en `buscar.js` en vez de sumar un archivo nuevo, mismo patrón que los otros modos — sigue en 11 de 12 funciones serverless).
- Cada tarea tiene un botón de acción directa que navega al día del turno y abre ahí mismo el mismo flujo inline de "Editar/Agregar teléfono" que ya existía en la fila de la agenda — la secretaria no tiene que buscar al paciente a mano.
- Se muestran hasta 6 tareas (las más próximas primero), con un contador "+N pendientes más" si hay más. Si no hay ninguna tarea, la sección entera queda oculta (no deja un cartel vacío ocupando espacio).
- Probado con datos simulados (sin credenciales de Google en esta máquina): estado vacío, tarea "Agregar teléfono", y tarea "Confirmar teléfono" navegando a otro día y abriendo el editor con el país ya interpretado. Falta la prueba contra el Calendar real en producción — ver `tasks.md`.

## 2026-08-06 (segunda vuelta) — corrección de enfoque en teléfonos

- **Se reemplazó la normalización de teléfono que "adivinaba" el código de área por un selector de país explícito** (`intl-tel-input`, CDN, bandera + buscador, default Argentina) en los cuatro campos donde se carga un número nuevo: `/turnos`, y en `/gestion` nuevo turno, nuevo sobreturno, agregar/editar teléfono. El motivo: el enfoque viejo asumía Argentina/zona del consultorio para números cortos, lo cual está mal para pacientes de otras ciudades o países — ver `decisions.md`.
- Backend nuevo: `telefonoParaWhatsApp()` en `lib/googleCalendar.js` toma el E.164 validado que entrega la librería y arma el número final para `wa.me`, agregando el `9` de Argentina (comprobado empíricamente que la librería no lo incluye — ver `decisions.md`). `reservar.js`, `crear-turno.js` y `agregar-telefono.js` migrados a esta función.
- Los eventos nuevos marcan `Teléfono verificado: Sí` en la descripción. Los turnos viejos (incluido el rescate de teléfonos sueltos del 2026-08-05) no tienen esa marca: en `/gestion` se les sigue mostrando un WhatsApp de mejor esfuerzo (con la lógica vieja, `normalizarTelefonoWhatsApp()`, que se mantiene solo para esto) pero además un badge `⚠ Tel. a revisar`, para que la secretaria los confirme uno por uno en vez de darlos por válidos a ciegas.
- Probado en vivo: número de Concepción del Uruguay (3442), Buenos Aires (11) y Córdoba (351) desde Argentina, y un número de Uruguay — los cuatro casos arman bien el E.164, y el link de WhatsApp resultante abre el chat con el número correcto (confirmado vía wa.me).
- Fix chico de layout encontrado en el camino: en `/gestion`, a ancho de mobile angosto, el badge de tipo (Turno/Sobreturno/Bloqueado) quedaba superpuesto sobre el nombre del paciente cuando el nombre envolvía a una segunda línea (bug preexistente, no introducido por este cambio, pero se hacía más visible con el badge nuevo de "pendiente de revisión"). Se corrigió con `align-items: flex-start` en `.row`.

## 2026-08-06

- Botón "Mover": ícono cambiado a 🔄 (antes ✎, se confundía con "editar"), y ahora permite editar el motivo desde el mismo modal, tanto para turnos como sobreturnos.
- `normalizarTelefonoWhatsApp()` compartida: normaliza cualquier teléfono al formato que necesita `wa.me`, aplicada en `reservar.js`, `crear-turno.js` y `agregar-telefono.js`. Corregido en la misma vuelta un bug de colisión (números locales que arrancan con "34" se confundían con el código de país de España).
- Teléfono inválido en `/gestion` se trata como "sin teléfono" (no muestra un botón de WhatsApp roto).
- "Editar tel." permite guardar vacío para borrar un número mal cargado; el teléfono sigue siendo obligatorio solo al crear un turno/sobreturno nuevo.
- Botón de WhatsApp por fila: ícono real (SVG) en vez de emoji, mensaje precargado dinámico según hoy/mañana/fecha del turno.

## 2026-08-05 (día grande — varias vueltas)

- **Migración completa de `/turnos` a Google Calendar API propia**, sacando la dependencia de Google Apps Script y del iframe que rompía en Safari/iOS y navegadores embebidos (Instagram/Facebook/TikTok). `/turnos` pasó de iframe → redirect → página propia con calendario y horarios reales.
- Se sacó `attendees`/`sendUpdates` de la creación de eventos (cuenta de servicio sin domain-wide delegation no puede invitar asistentes). Títulos de evento pasaron a ser solo `"Nombre Apellido"`.
- **Se armó `/gestion` desde cero**: panel para la secretaria con login por `GESTION_KEY`, agenda del día (fusiona ambos calendarios), Nuevo turno/sobreturno, bloquear día completo / bloquear horario, mover, cancelar, vista semanal, buscador de pacientes, sidebar con resumen del día, autocompletado de teléfono al escribir el nombre, botón "+ Agregar teléfono" / "Editar tel." inline.
- Auditoría y corrección de zona horaria en el cliente: "hoy"/"ahora" se calculaban con getters locales de `Date`, rotos para visitantes en otro huso horario — corregido a `Intl.DateTimeFormat` con `timeZone` explícito en `/turnos` y `/gestion`.
- Migración de datos de un solo uso, corridas y confirmadas: limpieza de ~242 títulos viejos con formato `"Turnos (Nombre)"`, y rescate de ~242 teléfonos que estaban escritos sueltos en la descripción (sin la etiqueta `Teléfono:`) de 548 eventos revisados.
- **Incidente de infraestructura resuelto**: el plan Hobby de Vercel permite máximo 12 Serverless Functions por deployment; se llegó a 15 y el build empezó a fallar completo (sin aviso claro más que el dashboard). Se resolvió fusionando rutas relacionadas en archivos únicos con un campo `accion`/`modo` (`bloqueo-dia.js`, `evento.js`, `buscar.js` con sus modos). Quedó como regla permanente — ver `CLAUDE.md`.
- Teléfono pasó a ser obligatorio para todos los pacientes (antes era condicional a "paciente nuevo"). Se sacó el campo email del formulario de `/turnos` (no se usa para nada desde que no hay `attendees`).
- Pantalla de bienvenida especial para "paciente nuevo" en `/turnos` (logo, saludo cálido, botón de WhatsApp con mensaje precargado).
- Varios ajustes de diseño/UX en `/gestion`: sidebar en desktop con logo, saludo, resumen y buscador; buscador visible también en mobile; logo con proporción corregida; botón "Bloquear un día completo" ya no requiere estar parado en ese día.

## 2026-08-04

- Sitio inicial: home pública del consultorio, sección "Tratamientos" (antes "Servicios"), ajustes mobile.

## 2026-08-25 — Autosave tipo Google Sheets en /pacientes (movimientos y prestaciones, sin botón Guardar)

Pedido de Fausto: que Franco no tenga que apretar "Guardar" — el panel de la ficha guarda solo mientras escribe, como Google Sheets. Alcance acordado: todo el panel (movimientos, prestaciones y los campos de la ficha que ya eran autosave), ~1,2s después de la última tecla (debounce), y el botón Guardar desaparece (se mantiene Cancelar solo para cerrar el panel; "descartar" = borrar con retroceso, como Sheets).

**Cómo funciona (movimientos y prestaciones de obra social, mismos criterios):**
- Al escribir en un movimiento/prestación NUEVO, el autosave crea la fila y recuerda su número (`movFilaCreada`/`presFilaCreada`); cada cambio posterior edita ESA misma fila (nunca duplica). El indicador `autosave-hint` muestra "Guardando… / Guardado ✓" o el error.
- Al EDITAR una fila ya existente también autosave (escribir encima guarda en esa fila).
- Si el autosave creó una fila nueva y el odontólogo la vacía por completo (retroceso), la fila se limpia de verdad (`movimiento-limpiar`, nueva acción backend) — no queda basura. Excepción puntual a la regla "nunca borrar movimientos": esa fila la creó el propio autosave hace segundos.
- Una fila PREEXISTENTE vaciada NO se borra: se restaura el contenido original y el hint avisa que para quitarla está el ✕ (Anular en movimientos / Eliminar en prestaciones). La regla del consultorio (anular, nunca borrar) se mantiene intacta.
- Ni la fecha (precargada con hoy) ni el check "Autorizado" solos crean una fila: hace falta tratamiento, código o monto.
- Cancelar solo cierra el panel al toque; si quedó algo sin guardar (menos de 1,2s), el guardado pendiente corre en segundo plano con el contexto capturado (tokens `movSesionId`/`presSesionId`) — aunque se abra otro form al instante, cada guardado va a su propia fila.
- `guardarMovDatos`/`guardarPresDatos` encapsulan la escritura con contexto capturado; reintento automático a los 400ms si una escritura anterior sigue en vuelo (no se pierde la última tecla).

**Backend (`api/gestion/pacientes.js`):**
- Acción nueva `movimiento-limpiar` (+ su caso en la recuperación de respaldos): escribe celdas vacías en B:E y H de la fila para que vuelva a quedar libre. Solo la usa el autosave con filas que él mismo creó.
- `movimiento-agregar`/`prestacion-agregar` ahora devuelven `fila` también en la respuesta "pendiente" (respaldo): el autosave necesita saber qué fila reservó para seguir editándola y no encolar un segundo `agregar` que duplique la fila al recuperarse.

**Verificación:** sintaxis JS OK (bloque embebido + api), producción 200 tras el deploy. Falta verificación visual de Franco en el consultorio (consultorio abierto, sin tocar el flujo de atención).

## 2026-08-25 — Fix: datos de un paciente quedaban "pegados" al cambiar de paciente (autosave)

Bug reportado por Fausto en el panel de fichas (`/pacientes`): si escribía un movimiento (tratamiento, pago, debe, etc.) y después hacía "Ver todas las fichas" y abría OTRO paciente, seguían apareciendo los datos del paciente anterior. Era peor de lo que se veía — dos problemas encadenados:
- **UI**: los paneles de "Nuevo/Editar movimiento" y "Nueva/Editar prestación" quedaban abiertos (con su contenido) al salir de la ficha; al abrir otro paciente, el panel seguía arriba con los datos del anterior.
- **Integridad (lo grave)**: el autosave pendiente (1,2s) podía dispararse DESPUÉS de que `fichaActual` ya apuntara al paciente nuevo → escribía los datos del paciente A en la planilla del paciente B. Además `movFilaCreada`/`presFilaCreada` (el número de fila que el autosave creó) quedaban "dueños" de una fila de A cuando se abría B.

**Fix (pacientes/index.html)**:
- Cada form ahora recuerda **a qué ficha pertenece** cuando se abre (`movFichaId`/`presFichaId`), y TODOS los autosaves/flushes usan esa ficha (no `fichaActual` en vivo) → un guardado tardío nunca puede escribir en el paciente equivocado.
- Nueva función central `limpiarFormulariosAlNavegar()` que se llama en **todos** los puntos de navegación que salen de la ficha (volver a la lista, abrir otro paciente desde cualquier lado — lista, buscador, hoy, duplicados, fusión, deep-link —, vista de duplicados/fusión): cierra ambos forms con la misma semántica que Cancelar (lo pendiente se guarda hacia la ficha dueña), cancela timers, vacía campos, oculta hints y resetea el estado de autosave.
- Los forms se abren siempre con hints/estado limpio.
- `renderFicha()` y el polling quedan intactos (sus guards de `id` ya eran correctos).

Verificación: sintaxis JS OK, despliegue en producción 200. Falta la prueba visual de Franco (escribir un movimiento, volver a la lista, abrir otro paciente → no debe aparecer nada del anterior).

## 2026-08-25 — Fix CRÍTICO: la sección "Pacientes" de /gestion nunca se ejecutó (script roto)

Reportado por Fausto: en /gestion → Pacientes la lista aparece vacía y el buscador no funciona. Causa raíz encontrada en el commit que agregó las Fases 2-4 del sistema centralizado (364173a):
- El bloque de código de la vista Pacientes se insertó DENTRO de `<script defer src="/_vercel/speed-insights/script.js">` (se perdió el `</script>` de cierre al insertar el código nuevo).
- Según la especificación HTML, un `<script>` con atributo `src` IGNORA por completo su contenido inline → **ninguna** función de la sección Pacientes (`cargarPacientesCentral`, `abrirPerfilPaciente`, los listeners, etc.) existía en el navegador.
- Además el bloque había quedado FUERA del IIFE principal, así que aunque se hubiese ejecutado no habría tenido acceso a `gestionKey`/`escapeHtml`/`TIME_ZONE`/`cambiarVista`.

Fix (gestion/index.html): (1) se cerró el `<script src>` de Speed Insights; (2) todo el bloque del sistema centralizado se movió DENTRO del IIFE principal, justo antes del arranque.

Además (mejoras pedidas en el mismo reporte):
- **Lista completa con contador al entrar**: la vista baja la lista completa de la planilla (backend sin el límite viejo de 500 para búsqueda vacía — hasta 2000) y muestra "N pacientes en total" arriba (`.paci-contador`). Se refresca al entrar a la vista.
- **Buscador como cualquier buscador**: filtra EN EL CLIENTE sobre la lista ya bajada (instantáneo, sin pegarle a Google en cada tecla — cuota compartida con el consultorio), case/accent-insensitive, DNI con/sin puntos, teléfono y email. Enter busca al toque. Si no hay matches en la cache, cae al plan B del servidor (Calendar).
- Se arregló el bug del listener original que llamaba `cargarPacientesCentral('')` (borraba lo escrito) en vez de pasar el valor del input.
- Respuestas fuera de orden protegidas con token de secuencia (`paciReqSeq`).

Verificación: sintaxis JS OK (IIFE completo), estructura de scripts correcta. Falta verificación visual de Ayelen/Franco (entrar a Pacientes → lista completa con contador; escribir en el buscador → filtra al toque).

## 2026-08-25 — Turnos se confirman solos cuando hubo movimiento en la ficha ese día

Pedido de Fausto (con muchas preguntas una por una, respuestas en decisions.md): si un
paciente tiene un turno el día D y en su ficha hay un MOVIMIENTO válido (no anulado) con
fecha D, ese turno queda "Confirmado: Sí" automáticamente — aunque sea viejo y nadie lo
haya confirmado a mano. Reglas: solo movimientos (NO prestaciones); se compara la fecha
del movimiento contra el día del turno (sirve la carga histórica); aplica a pasado/hoy/
futuro por igual; anulados no cuentan; varios turnos del mismo día se confirman todos
(incluye sobreturnos); identidad por DNI y si no nombre exacto; homónimos sin DNI ese día
→ no se confirma ninguno; un "Confirmado: No" puesto a mano se respeta (los turnos viejos
no tienen ninguna marca, así que se confirman); se registra en el historial como
'turno_confirmado_automatico'.

**Cómo**: nuevo lib/confirmarTurnosPorMovimiento.js (helper compartido, no suma función al
límite del plan). Hooks: (1) al guardar un movimiento nuevo (movimiento-agregar) se
confirman los turnos del paciente en esa fecha; (2) al editar un movimiento y CAMBIARLE la
fecha (el front avisa con confirmarAuto); (3) al crear o mover un turno a un día que ya
tiene movimiento en la ficha (crear-turno.js y evento.js, best-effort). Pasada retroactiva
única: modo temporal `confirmar-turnos-por-movimiento` en pacientes.js (CRON_SECRET,
dry-run por default; corre con ?dryRun=0 en tandas ?maxFichas=/?offset=). Se saca del
código apenas se confirme (regla del proyecto).

**Resultado de la pasada retroactiva (EJECUTADA 2026-08-25, con el CRON_SECRET)**: la
pasada real marcó como confirmados **~120 turnos** en todo el historial. Corrida por tandas (maxFichas/offset) para no
agotar la cuota de lectura de Google compartida con el consultorio. **Verificación de
control**: pasada de idempotencia en dry-run sobre las 198 fichas → 145 con movimientos,
**0 turnos pendientes** (todo lo que correspondía quedó confirmado; la regla no pisa
"Confirmado: No" manuales ni repite trabajo). El modo temporal `confirmar-turnos-por-movimiento`
se **dio de baja del código** (regla del proyecto); el helper lib/confirmarTurnosPorMovimiento.js
queda con solo las funciones que usan los hooks en vivo.

## 2026-08-25 — Porcentaje de asistencia por paciente en /gestion (pestaña Pacientes)

Pedido de Fausto (respuestas a las preguntas en decisions.md): en la lista de Pacientes de
/gestion, cada paciente con ficha muestra su **porcentaje de asistencia** en una píldora de
color (verde → amarillo → rojo según 0–50–100) con una línea de detalle ("N visitas · M
inasistencias") y "Última visita". La lista se ordena por varios criterios (nombre, % de
asistencia mejores/peores, más visitas, más inasistencias, último atendido).

**Reglas** (acordadas con Fausto): asistió = movimiento válido ese día en su ficha; el % se
calcula POR TURNO (si hubo movimiento ese día, todos los turnos de ese día cuentan); el
denominador son los turnos pasados (fecha < hoy, los cancelados se borran y no cuentan; los
sobreturnos sí cuentan); visitas = días distintos con movimiento ≤ hoy (incluye urgencias
sin turno). Sin ficha o sin movimientos → sin píldora. Sin turnos pasados → aparece sin
píldora. Identidad por DNI primero y si no nombre exacto; homónimos sin DNI ese día no
cuentan para nadie; se respeta un "Confirmado: No" explícito. Cálculo: turnos pasados 0 →
sin píldora; si no, redondeo de turnosAsistidos/turnosPasados.

**Cómo**:
- `lib/asistenciaPacientes.js` (helper nuevo, no suma función al límite del plan):
  `recalcularAsistencia()` (indexa el calendario principal 2020→ayer, excluye hoy/futuro y
  bloqueos, atribuye turnos por DNI/nombre exacto) y `atribuirTurnosPasados()`.
- Columnas nuevas en la planilla "Pacientes consolidados (no tocar)": encabezado A1:M1
  idempotente (I..M = turnosPasados, turnosAsistidos, visitas, ultimaVisita, calcActualizado).
  Los upserts nunca tocan I..M — solo el recálculo.
- `api/gestion/pacientes.js`: modos GET `recalcular-asistencia` (botón, clave del gestor,
  soporta dryRun/maxFichas/offset para tandas) y `recalcular-asistencia-cron` (CRON_SECRET).
  Nuevo cron en vercel.json: `30 8 * * *` (5:30 Argentina).
- `api/gestion/buscar.js` (modo pacientes-central): cada paciente trae turnosPasados/
  turnosAsistidos/visitas/ultimaVisita/calcActualizado.
- Frontend `gestion/index.html`: píldora con color `hsl(pct*1.2, 70%, 55%)`, línea de
  detalle con visitas e inasistencias, "Última visita", selector de orden y botón
  "Actualizar %" que corre el recálculo en tandas de 40 fichas y refresca la lista.

**Ejecución en producción (2026-08-25, con CRON_SECRET)**: recálculo completo por tandas
(?maxFichas=40&offset=) sobre las **204 fichas** (204/204, una tanda topó con cuota de
lectura de Google y se reintentó). Verificado en planilla por
muestreo. Queda el cron diario de 5:30 para mantenerlo actualizado.


## 2026-10-24 — Fix: `escrituraPrimariaActiva()` sin argumento siempre daba false
- `lib/escrituraPrimaria.js`: el default de `env` pasa de `{}` a `process.env`. Los llamados sin argumento (`lib/adminConfig.js`, `api/gestion/admin.js`) nunca detectaban `SUPABASE_WRITES_PRIMARY`, así que config/logs/horarios seguían cayendo a Google. Detectado con el harness "sin Google". Tests: 119/119.

## 2026-10-24 — Tramos 10–11: handlers sin Google (PENDIENTE de merge hasta aplicar el SQL)
- Contacto/DNI de turnos, bloqueos de horarios, buscar (tareas/feriados/perfil), pacientes (ficha/teléfono/hoy/cumpleaños/completar-teléfono) y admin (horarios/monitoreo/exports/sin-ficha) usan Supabase con los flags primarios; sin fallback a Google. `mapeos` devuelve `[]` y `metricas-avanzadas` 503 con AGENDA_PRIMARY (falta RPC).
- SQL: `supabase/agenda_contacto_dni_bloqueo_id.sql` (aplicar ANTES de mergear). Harness dinámico (googleapis parcheado + fetch simulado): 0 llamadas a Google en 52 casos. Tests 121/121.

## 2026-10-24 — Fix urgente: `getConfig` vuelve a leer de Google las claves aún no migradas
- Tras el fix de `escrituraPrimariaActiva` (#85), `getConfig` devolvía el default si la clave no estaba en Supabase: `reservaOnlinePausada` (default = pausada) y `horarios` no estaban migradas → riesgo de reserva online pausada. Ahora, si falta la clave, se lee de Google (solo lectura) y se copia a Supabase. Cuando Supabase tenga las 5 claves (textos, listas, radios, horarios, reservaOnlinePausada), Google deja de usarse solo.

## 2026-10-25 — Fix: turnos sin `fichaId` en /gestion con la agenda en Supabase
- `api/gestion/turnos-dia.js`: la rama `SUPABASE_AGENDA_PRIMARY` devolvía la lista antes de asignar `fichaId`, por eso /gestion mostraba "Crear ficha" en todos los turnos. La asignación (DNI exacto, o teléfono si no hay DNI; ambiguo = no asigna) pasó a `asignarFichaId()` y se usa en ambas ramas, para cualquier fecha (pasada, actual o futura). `lib/agendaSupabase.js` expone `__dni`/`__telefono` de las columnas como respaldo si la descripción no los trae. Test: `tests/turnosDiaFichaId.test.js`. Tests 122/122.

## 2026-10-25 — `fichaId` de turnos: solo por DNI exacto (sin teléfono)
- `api/gestion/turnos-dia.js`: se quitó el cruce por teléfono (los chicos usan el teléfono de los padres). Solo DNI exacto y no ambiguo; el resto (sin DNI, nombre parecido, duda) lo asigna Fausto en `/admin` → sin ficha.

## 2026-10-25 — Links/QR al paciente con el dominio de VONN
- `api/gestion/pacientes.js`: `baseUrlPublica(req)` — el QR "Mis datos" (autoficha-token) y el link de receta usan siempre `https://odfrancovinzon.vonn.com.ar`; solo los previews de Vercel conservan su host. `gestion/index.html` (link de confirmación de turno) y `pacientes/index.html` (compartir) usan el dominio fijo en vez de `location.origin`. Antes la cámara mostraba `od-francovinzon.vercel.app`. `REDIRECT_URI` de OAuth no se toca (está registrado en Google).

## 2026-10-25 — Localidad: "C Del U" y variantes pasan a "Concepción del Uruguay"
- `lib/fichaMotor.js`: `localidadCanonica()` se aplica en `actualizar-campo` de `localidad` (cubre /pacientes, crear ficha y autoficha). Test: `tests/localidadCanonica.test.js`. Las fichas existentes se corrigieron aparte con un UPDATE en Supabase (ver abajo en este mismo día).

## 2026-10-25 — Localidad: todas las del desplegable se escriben bien
- `localidadCanonica()` ahora mapea toda localidad a la forma de `assets/combo-localidad.js` (ignora tilde/mayúsculas/"Entre Ríos"; "Gchu" → Gualeguaychú). Fichas existentes corregidas con UPDATE en Supabase (Gchu 8, San Jose/San José, Urdinarrain Entre Rios). Tests 126/126.

## 2026-10-25 — Mapeo teléfono↔ficha ("¿Es este paciente?") en Supabase
- Nuevo `lib/mapeosSupabase.js`: los mapeos viven en la configuración de Supabase (clave `mapeosTelefonoFicha`); la primera lectura copia la planilla de Google una sola vez (migración perezosa) y de ahí Google no se usa. `obtenerMapeos` y `confirmar-match` (api/gestion/pacientes.js) lo usan con WRITES_PRIMARY. Antes `mapeos` devolvía `[]` y las confirmaciones nuevas no se guardaban en Supabase. Test: `tests/mapeosSupabase.test.js`.

## 2026-10-25 — Métricas avanzadas de /admin con la agenda en Supabase
- `getMetricasAvanzadas` (api/gestion/admin.js) ya no responde 503 con `SUPABASE_AGENDA_PRIMARY`: ocupación e inasistencia ya leían `turnosDesdeSupabase()`, solo faltaba no crear el cliente de Calendar. Verificado con el harness sin Google (ocupación, deuda, finanzas, público objetivo).

## 2026-10-25 — Sellar la configuración en Supabase + interruptor `CONFIG_SOLO_SUPABASE`
- `POST /api/gestion/admin` `recurso: 'sellar-config'` (ADMIN_KEY): copia desde Google las claves de config que existan (horarios, reservaOnlinePausada, textos, listas, radios) y guarda el valor por defecto de las que no existan, sin pisar las ya guardadas en Supabase.
- `CONFIG_SOLO_SUPABASE=1` (variable de entorno, opcional): `getConfig` deja de consultar Google. Activar recién después de sellar. Test: `tests/sellarConfig.test.js`.

## 2026-10-25 — Botón "Pasar configuración" en /admin → Accesos
- Llama a `sellar-config` (ver entrada anterior) sin necesidad de terminal.

## 2026-10-25 — Menos dudas turno↔ficha (el "¿Es este paciente?" se mantiene)
- `lib/identidadTurno.js` (`mismaPersonaEstricta`): misma persona = DNI idéntico, o (sin DNI) nombre completo exacto + mismo teléfono; el teléfono solo nunca alcanza. `getSinFicha` (admin) lo usa: todo turno con nombre parecido/teléfono compartido aparece en /admin → Pacientes sin ficha para asignarlo a mano (antes quedaba oculto por el cruce por teléfono). `turnos-dia` usa la misma regla para `fichaId`.
- Al asignar a mano en /admin (`asignar-ficha`) se guarda también el "Sí" del mapeo teléfono↔DNI, así /pacientes deja de preguntar "¿Es este paciente?" por esa persona. Se rechaza asignar un turno sin DNI cuyo teléfono ya es de otra ficha (familiar). Tests 130/130.
- 2026-10-26: abrir ficha con Supabase primaria ya no exige comparar con Drive; fichas con ficha_version 0 (57) daban 503 'No se pudo leer la ficha en Supabase'.
- 2026-10-26: lectura de ficha con Supabase primaria espera hasta 8 s (antes 3 s) antes de dar 503.
- 2026-10-26: crear ficha con Supabase primaria fallaba con 'No se pudo crear la ficha' si el formulario traia email (campo que la ficha no guarda); ahora se ignora.
- 2026-10-26: al crear ficha con Supabase primaria, el email (y telefono/DNI) se guardan en el registro central de pacientes (consolidados), como en el camino Google.
- 2026-10-26: con agenda en Supabase, /gestion mostraba todos los turnos sin confirmar (leia 'Confirmado: Sí' de la descripcion pero la confirmacion vive en la columna confirmado); eventosAgenda ahora lo refleja (descripcionConConfirmado).

## 2026-11-26 — Cartel de cumpleaños en /gestion y /pacientes
- `assets/cumples-hoy.js`: cartel fijo en la barra izquierda (debajo de la fecha) con los pacientes con turno hoy que cumplen años, con hora del turno y edad. Se recarga cada 10 min y al cambiar de día.
- `api/gestion/turnos-dia.js`: con `?cumples=1` (y un solo día) agrega `cumple: { edad }` a los turnos con ficha confirmada por DNI, leyendo la fecha de nacimiento de la ficha en Supabase (`lib/cumples.js`). Sin el parámetro no cambia nada. 29/2 se festeja el 28/2 en años no bisiestos. Sigue en 12/12 funciones.

## 2026-11-26 — /admin "Pacientes sin ficha": turnos compartidos y asignaciones que no se guardaban
- Turnos con varias personas en el nombre ("Ana y Beto Ejemplo"): `lib/turnoCompartido.js` separa los nombres y sugiere la ficha de cada uno (mismo teléfono + apellido + nombre que empieza igual). En /admin aparece "Turno de 2 personas" con botón "Vincular a las 2 fichas"; se guarda en la config `turnosCompartidos` (recurso POST `turno-compartido`) y deja de figurar sin ficha. No se toca el turno ni la agenda.
- Candidatas: `getSinFicha` suma las fichas de Supabase que no tienen fila en consolidados (antes no aparecían).
- Asignar ficha a una persona sin DNI actualizaba la fila propia de la ficha (el RPC buscaba primero por ficha_id) y la persona seguía "sin ficha" aunque /admin decía OK. Ahora se manda el `id` exacto de la fila y se verifica después de guardar. Requiere la función de `supabase/consolidados_upsert_por_id.sql`.
- Tareas de /gestion: un feriado marcado "Sí, se atiende" (marcador `feriado_atendido`) aparecía como "Reorganizar turnos" porque con la agenda en Supabase el marcador llega como `__tipo` y no en la descripción (caso 7/12/2026, 14 turnos). `buscar.js` ahora lo reconoce.

## 2026-11-26 — Reserva online pausada en el servidor + dólares aparte en /admin
- `api/reservar.js`: si la reserva online está pausada, el servidor rechaza crear turnos (antes solo se ocultaba en la pantalla).
- `api/gestion/admin.js`: los cobros en USD ya no se suman a los pesos; se informan aparte (`cobrosUsdPorMes`) y `/admin` los muestra en una línea.

## 2026-11-26 — Respaldo diario: avisa si no se crea
- `healthcheck`: si el respaldo diario devuelve "no ok" ahora manda alerta (`avisarFallo`) y el cron marca error, en vez de pasar en silencio.

## 2026-11-27 — Feriado atendido (7/12) con agenda en Supabase
- Migración `agenda_ignorar_feriado_atendido`: `consultorio_agenda_crear_turno` y `consultorio_agenda_mover` ya no tratan el marcador `feriado_atendido` como bloqueo (antes impedía dar turnos ese día).
- `buscar.js?modo=feriados`: con agenda en Supabase ahora informa `atendido`/`bloqueado` reales (antes siempre false → el cartel no reflejaba el marcador).

## 2026-11-27 — Identidad de pacientes más estricta
- `normalizarDni()`: un DNI de relleno (menos de 6 dígitos o todos iguales, ej. 00000000) se trata como "sin DNI".
- Migración `ficha_por_identidad_solo_dni_real`: `consultorio_ficha_por_identidad` ya no identifica por teléfono solo (el botón "Revisar mis datos" del link de confirmación solo aparece con DNI real y único).

## 2026-11-27 — "¿Es este paciente?" no pisa nombres distintos
- `confirmarMatch`: solo completa un nombre (ficha o turno) si el más corto está contenido palabra por palabra en el más largo; si difieren, no cambia nada (`esExtensionDeNombre` en `lib/identidadTurno.js`).

## 2026-11-27 — Campañas: los números se congelan al cerrar
- Al finalizar una campaña se guarda un resumen (`resumenFinal`) con sus totales (pacientes nuevos, recurrentes, etc.); desde entonces no cambian aunque se creen fichas o se resuelvan casos después. La inversión y el costo por paciente nuevo sí se recalculan si se edita la pauta. Si se editan las fechas de una campaña cerrada, el resumen se vuelve a guardar.
- Las campañas ya cerradas antes de este cambio no tienen resumen guardado y siguen calculándose en vivo.

## 2026-12-21 — /pacientes: tratamientos con inicio y finalización
- Panel "Tratamientos" arriba de la ficha: varios a la vez, cada uno con "En tratamiento de X hace Y", botón "Finalizar tratamiento" (pide la fecha) e historial con inicio, fin y duración. Se puede editar, reabrir y eliminar.
- Se guarda en `tratamientos: [{ id, nombre, inicio, fin }]` (fechas `aaaa-mm-dd`, `fin` vacío = en curso) dentro de `ficha_json`; sin migración de base. Acciones `tratamiento-agregar|editar|finalizar|reabrir|eliminar` en `api/gestion/pacientes.js` + `lib/fichaMotor.js`. Solo Supabase: la planilla de Google no tiene dónde guardarlo. Fusionar fichas conserva los de ambas.
- No toca saldos ni movimientos. El campo "Plan de tratamiento" sigue igual. Cálculo del tiempo en `assets/tratamientos.js`. Tests: `tests/tratamientos.test.js`.

## 2026-12-21 — Intérprete de visitas con Claude (sin pantalla todavía)
- `lib/interpreteVisita.js` + acción `interpretar-visita` en `api/gestion/pacientes.js` (GESTION_KEY): convierte lo que cuenta el odontólogo en motivo, trabajos (tipo, piezas, caras), costo, pago, forma de pago y próximo turno. No escribe en la ficha. Saca nombre y DNI antes de mandar el texto. Requiere `ANTHROPIC_API_KEY` en Vercel; opcional `VISITA_MODELO`.
## 2026-12-21 — /pacientes: sin Lucía, "Motivo" y ancho completo
- Se sacó el asistente público (Lucía) de `/pacientes`: es solo para la web pública.
- En Movimientos la columna y el campo "Tratamiento" pasan a llamarse "Motivo" (solo texto en pantalla; el dato sigue siendo `tratamiento`).
- La página usa hasta 1760 px de ancho (antes 1240).

## 2026-12-21 — Chat "+" en la ficha
- Botón "+" abajo al medio: el odontólogo cuenta la visita con sus palabras, la IA pregunta lo que falta y muestra un resumen; recién con "Confirmar y guardar" pasa a Movimientos. Si la IA falla, ofrece cargarlo a mano.
- Se guarda con la acción `visita-guardar` (solo Supabase, nunca cae a la planilla): un movimiento por forma de pago, todos con el mismo `visitaId`, que hace que reintentar o corregir reemplace en vez de duplicar.
- El primer movimiento lleva `trabajos` (tipo, piezas, caras) y `proximoTurno`. Para leer trabajos usar siempre `trabajosVigentes()` (`lib/fichaMotor.js`): descarta anulados y motivos cambiados a mano.
- Con dólares de por medio se muestra y se puede cambiar de qué deuda se descuenta el pago. El formulario manual suma "Próximo turno".
- Si la IA falla se muestra el código del motivo y se avisa (`avisarFallo`), sin el texto de la visita.
