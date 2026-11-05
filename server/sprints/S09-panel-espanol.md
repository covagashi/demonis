# Sprint S09: panel de administración en español

**Estado:** HECHO (5-nov-2026). **Depende de:** nada.
**Ejecutor:** SONNET; HAIKU para aplicar la tabla.

## Objetivo

El panel PHP de upstream (`../../Demonis/04-Management/Web/public`, unos 270 ficheros y 30 000
líneas) está en francés y el usuario no lo habla (5-nov-2026). Se traduce entero al español sin
tocar `Demonis/`, que es de solo lectura.

## Cómo

El `../panel/Dockerfile` ya copia el panel original y le aplica `../panel/patches/*.patch`. Se
añade un paso más después de los parches: `../panel/i18n/apply.php` (o un script equivalente
dentro de la imagen) que sustituye los textos visibles según `../panel/i18n/es.json`, una tabla
de texto francés a texto español. Solo se tocan textos visibles: contenido HTML, `title`,
`placeholder`, `aria-label`, mensajes de `alert`/`confirm` y las cadenas que el JS y el PHP
muestran. Nunca identificadores, claves JSON, nombres de columna ni rutas. `lang="fr"` pasa a
`lang="es"`.

## Lectura

- `../panel/Dockerfile`, `../panel/patches/` y `../panel/apache-demonis.conf`.
- `../../Demonis/04-Management/Web/public/index.php`, `accounts.php` y `settings.php`, para ver
  cómo están escritos los textos.

## Tareas

- **T1. Extracción.** Script que saca del panel los textos visibles en francés a
  `../panel/i18n/es.json` (francés como clave, español vacío), con el fichero de origen.
- **T2. Traducción** de la tabla, con la terminología del juego en español (la del lang `es`).
- **T3. Aplicación** en el `Dockerfile`; falla el build si un texto de la tabla ya no aparece
  (upstream cambió) para que se revise.
- **T4. Comprobación**: recorrer cada página del panel con Playwright y buscar texto francés con
  el detector del sprint 46 T1; ninguna acción del panel deja de funcionar (arrancar, parar,
  guardar, cuentas).

## Comprobaciones

- `docker compose --profile panel up -d --build panel` construye y el panel abre en español.
- El recorrido de la T4 sin texto francés fuera de las excepciones y sin errores de JS.

## Informe (5-nov-2026)

Todo en `../panel/i18n/` (ver su `README.md`).

- **T1.** `panel-i18n.php extract` analiza HTML, PHP y JS y saca 16 451 textos a `es.json`. Con
  el lang del cliente usa además como señal las 6 500 palabras que solo existen en `lang/fr`.
  Se extrae sobre el panel ya parcheado (los parches quitan y añaden cadenas).
- **T2.** Traducidas todas (1,7 MB de francés, en 34 lotes en paralelo) con `../panel/i18n/GLOSARIO.md`,
  que fija la terminología del lang `es`. Un repaso posterior cambió por su nombre oficial del
  lang `es` los nombres de misiones, monstruos, zonas y PNJ que habían quedado en francés (264
  entradas). Se comprobó entrada por entrada que se conservan `${...}`, `$variables`, `%s`,
  etiquetas, entidades y escapes. Los textos que son código (SQL, cabeceras, clases CSS) y las
  frases de confirmación en mayúsculas que compara el PHP se quedan iguales.
- **T3.** El `Dockerfile` ejecuta `panel-i18n.php apply` tras los parches: sustituye en una sola
  pasada con el mismo análisis (nunca una subcadena) y falla si un texto o una sustitución de
  `code` ya no aparece. La sección `code` resuelve el único plural hecho con `'s'` que no admite
  tabla («opción/opciones»). Prueba de estrés: con todas las traducciones sustituidas por textos
  con `'`, `"` y `` ` ``, los 270 ficheros pasan `php -l` y `node --check` (también los scripts en
  línea de los HTML).
- **T4.** `recorrido.mjs --acciones`: 58 páginas, 0 líneas en francés fuera de las excepciones, 0
  errores de JS; Guardar, Copia SQL, Detener Game, Iniciar Game y Cuentas funcionan. Antes de la
  traducción el mismo recorrido daba 2 757 líneas en francés. Como el sprint 46 no tiene aún su
  detector, la T4 usa uno propio (palabras francesas y letras que el español no usa).
- Los mensajes de `../panel/ops/` (código nuestro) se tradujeron en el fuente.

**Excepciones** (en `recorrido.mjs`): datos del juego que vienen de la base de datos o de
`Runtime/` (nombres del bestiario, sprint 46), nombres propios sin nombre oficial en el lang `es`,
ejemplos de código del menú de administración, rutas y nombres de fichero, y las respuestas del
Java del game («Sauvegarde terminée.», sprint 46 T4). El Studio sigue sin funcionar en Linux
(página de mantenimiento, ya traducida).

**Notas.** Con podman sin root, el panel necesita en el `docker-compose.override.yml` local el
socket de podman en `/var/run/docker.sock` y `userns_mode: keep-id` con `user: "0"`; sin eso,
Guardar y Copia SQL fallan al escribir en `management-control`. El panel regenera
`server/game/smart-loot-runtime.tsv` con la cabecera en español; el Java ignora las líneas `#`.
