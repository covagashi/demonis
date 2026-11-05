# Sprint 46: todo el juego en español

**Estado:** HECHO (5-nov-2026, informe en `reports/sprint-46.md`). **Depende de:** nada. Conviene cerrarlo antes de abrir la web (sprint 43).
**Ejecutor:** SONNET para las tablas y el pipeline; OPUS revisa la terminología de combate.

## Objetivo

Que ningún texto que ve el jugador salga en francés. El usuario no habla francés (5-nov-2026) y
varios datos propios de Demonis solo existen en ese idioma.

## Qué sale en francés hoy

- **Clases modernas** (ids 21 a 27): `assets-web/demonis/modern/spells.json`, 154 hechizos con
  `name`, `description` y efectos (`ranks[].effects`, `criticalEffects`) en francés o mezclados
  («Daños: 13 a 15 (fuego)» junto a «Bonus Combo : +4 dommages...»), y `classes.<id>.role`
  («Bombes - placement», decisión 28 de `../docs/decisions.md`).
- **Bestiario**: `assets-web/demonis/bestiary/` (zonas, familias y texto de búsqueda,
  «Amakna | Donjon des Champs»).
- **Mensajes `INFOS_` y `ERROR_` del lang**, que vienen en francés en el lang `es` (decisión 16
  de `../docs/decisions.md`, backlog del sprint 30).
- **Respuestas del servidor**: comandos de jugador y de MJ (`../docs/server-issues.md`, «El
  Java contesta a los comandos MJ en francés»), Héroes (`YHT` y `YHQ`, misma página) y el resto de
  textos literales en francés de `../../server/game/src/` que llegan al cliente.

## Lectura

- `../docs/decisions.md` (decisiones 16 y 28) y `../docs/server-issues.md`.
- `../tools/pipeline/` (la etapa que genera `demonis/modern` y `demonis/bestiary`).
- `../packages/game-core/src/data/modernClasses.ts` (nombres en español ya decididos).

## Tareas

- **T1. Inventario.** Script que recorre `assets-web/demonis/**/*.json`, el lang `es` y las
  cadenas literales del game y lista lo que está en francés (palabras frecuentes del francés
  como detector). Sale `docs/textos-frances.md` con cuántos hay por origen.
- **T2. Hechizos y roles de las clases modernas.** Tabla de traducción versionada
  (`tools/pipeline/i18n/demonis-modern.es.json`, de clave original a texto) que la etapa del
  pipeline aplica al generar. Terminología igual que la del lang `es` de Ankama (PA, PM,
  «daños», «alcance», nombres de estados). Los nombres de hechizo propios se traducen solo si
  el lang no trae uno oficial.
- **T3. Bestiario y `INFOS_`/`ERROR_`** con el mismo sistema de tablas.
- **T4. Servidor.** Los literales en francés que llegan al jugador pasan a español en
  `../../server/game/src/`, sin cambiar el protocolo. Lista en el informe.
- **T5. Guardia.** Un test del pipeline falla si una salida de `assets-web/demonis/` contiene
  palabras del detector de la T1, con una lista de excepciones (nombres propios).

## Comprobaciones

- `pnpm check`, `pnpm test:ui` y `./gradlew build detekt` en verde.
- El detector de la T1 da 0 fuera de las excepciones.
- Capturas de la ventana de hechizos de un Zobal y de un Tymador y del bestiario, revisadas.
