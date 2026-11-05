# Sprint S09: panel de administración en español

**Estado:** PENDIENTE. **Depende de:** nada.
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
