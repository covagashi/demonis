# demonis-cliente: instrucciones para agentes

Cliente web sin Flash para el servidor Java Demonis (Dofus Retro 1.43.7).
Trabajan en él agentes de Claude: Opus, Sonnet y Haiku. Devin ya no se usa (desde el 20-oct-2026): las
tareas que los sprints cerrados atribuyen a DEVIN son historia; en los pendientes ya están repartidas.
Este fichero manda sobre cualquier costumbre propia del agente.

## Global rules

- Always use `uv run` instead of `python`, `python3`, or `python3.exe` to execute Python scripts and commands.
- Do not use em-dashes in any generated text. Use period, comma, semicolon, colon, or parentheses as appropriate to the syntactic role.
- Do not use emojis or emoticons in generated text unless explicitly requested or required by the file's existing convention.
- La prosa dirigida al usuario (chat, opciones de AskUserQuestion, informes de sprint) va siempre en español gramaticalmente correcto, con acentos, aunque el código o los comentarios estén en inglés o en ASCII.
- Omit LLM tics in generated text (no "Great question", no "Let me...", no closing summaries that repeat the body).

## Reglas del proyecto (no se negocian)

1. **Nada de Flash al ejecutar**: ni SWF, ni PepperFlash, ni AS2, ni Ruffle. Los SWF solo se leen en `tools/pipeline` (offline) y en el oráculo de tests.
2. **No reciclar experimentos**: no leer ni copiar `../web-client-experimento`, `../nuevo-cliente` ni `../servidor`. El repo de Hetwan (`dofuspixiclient`) no tiene licencia: solo puede servir de inspiración, nunca copiar su código.
3. **El servidor es Demonis en Kotlin** (`../server/game`, `../server/login`), conversión mecánica del Java original (`../Demonis/01-login`, `../Demonis/02-game`), que sigue siendo la referencia que se cita. El cliente se adapta al servidor. Un posible bug del servidor se documenta en `docs/server-issues.md` con `archivo:línea` del Java original; desde el 2-nov-2026 el servidor sí se modifica cuando un sprint lo pide (Héroes, compañeros, mapas vecinos, combate), y cada cambio de protocolo se documenta en los dos lados.
4. **Fuente de verdad del protocolo**: el código Java de Demonis y las capturas del oráculo (`fixtures/golden/`). Cada paquete implementado cita `archivo:línea` del Java en un comentario.
5. **Dofus Retro tal cual, en el navegador (3-nov-2026).** Tras la `v1.0.0` el juego no cambia: la paridad con el Flash sigue valiendo y el trabajo es llevar el cliente al navegador según `../docs/hoja-de-ruta.md`. Sprints en `sprints/README.md`.
6. **Capas** (ver `docs/ARCHITECTURE.md`): `protocol` y `game-core` no importan DOM, React ni Pixi. El renderer no conoce prefijos de paquete. Lo comprueba `dependency-cruiser` en `pnpm check`.
7. **Versiones fijadas**: ninguna dependencia con `latest`, `^` ni `~`; siempre versión exacta y lockfile versionado.
8. **Textos de UI en español** con tildes y eñes (ya no hay Flash, así que no hay problema de codificación). Las claves de i18n van en inglés.
9. **Cada paquete de red** tiene parser, emisor (si aplica), un ejemplo real en `fixtures/golden/` y un test.
10. **Navegadores**: el juego corre en Chromium, Firefox y Safari recientes, en Windows, macOS y Linux (decisión del usuario, 21-oct-2026; desde el sprint 43 solo hay cliente web). Nada de APIs que solo existan en un navegador o sistema sin su alternativa en los demás. Las capturas aprobadas de `test:ui` son por plataforma (`-win32`, `-darwin`, `-linux`) y las genera Chromium; Firefox y Safari se miran a mano (`docs/qa-release.md`). Desde el sprint 55 también se juega en móvil y tableta, en horizontal: Safari de iOS y Chrome de Android recientes. Las pruebas de `test:ui` emulan un iPhone, un Pixel y un iPad en Chromium (`e2e/sprint55-*.spec.ts`); los móviles reales se miran a mano. Lo táctil no cambia el PC: va detrás de `data-device` (`tablet`, `phone`) o de `pointer: coarse`.

## Ejecutores

Cada sprint y cada tarea declaran su ejecutor con una línea de motivo. Reparto por tipo de trabajo:

| Ejecutor | Para qué | Por qué |
|---|---|---|
| **SONNET** (Sonnet 5.5, `high`) | Protocolo, parsers, reducers con spec cerrada, CLI, etapas del pipeline con salida determinista, tests, e2e y empaquetado; paneles y pantallas React siguiendo el sistema de diseño, pegamento de render, revisiones por tarea | Rinde bien con especificación exacta y criterios verificables por comando, y tiene buen criterio visual con referencias claras |
| **OPUS** (Opus 5.5, `high`) | Contratos e invariantes: sistema de diseño, renderer del mundo, sprites con zonas de color y accesorios, hechizos, arquitectura de Héroes, UI de combate, revisiones finales | Problemas abiertos o donde un error se propaga a varios sprints |
| **HAIKU** (Haiku 4.5) | Trabajo mecánico de Claude: andamiaje, conversiones, ejecutar verificaciones, merges, ediciones de documentación por script | Barato y suficiente para lo mecánico |

Orquestador de sesión Claude: Opus 5.5 en `medium`, nunca Fable. Fable 5.1 en `high` solo como escalado, tras un fallo de Opus en una pregunta concreta, y se anota en el informe.

## Proceso

- En cada llamada a Agent o a `agent()` se pasa `model` explícito. El nombre del subagente sigue `<plan>_<rol>` (por ejemplo `s07_t2`, `s07_final`, `s07_r2-verify`).
- Como máximo 5 agentes a la vez, solo en carriles con interfaces congeladas. Nunca dos escritores en el mismo árbol; un plan por worktree.
- Revisión por tarea solo en tareas de integración o de criterio. Las tareas mecánicas bien especificadas con checks nombrados en verde pasan directas. Máximo 2 rondas de corrección por tarea y 2 en la revisión final; si quedan hallazgos tras la segunda, se para y se escala al usuario.
- Cada tarea cabe en unos 210k tokens de contexto y trae su lista de lectura (unas 5 referencias, como mucho unos 15k tokens). Quien implementa lee solo la cabecera del sprint, su tarea y esa lista.
- Test primero solo donde compensa: una tarea que interpreta una regla del juego, toca aritmética (rejilla, caminos, línea de visión, zonas, daño) o corrige un bug muestra su check en rojo antes de implementar, con esa salida en el informe. El resto está hecha cuando sus checks nombrados están en verde.
- Pregunta abierta sin firma del usuario: si es de impacto alto (cambia un contrato, un invariante, la aritmética de una regla o algo de lo que dependen varios sprints), las tareas que dependen de ella quedan bloqueadas y se sigue con lo que no depende. Si es de impacto bajo, se aplica la opción provisional y se anota en `docs/decisions.md`.
- Se muestran pruebas en lugar de afirmar: el comando ejecutado y su salida relevante, o el resultado del test.
- Los revisores solo señalan huecos que afectan a la corrección o a los requisitos del sprint. Estilo y mejoras opcionales van en una lista aparte y nunca abren una ronda de corrección.
- Al compactar contexto se conservan: sprint y tarea actuales, ficheros modificados, comandos de build y test en uso, y decisiones del usuario aún no escritas en disco.

## Decisiones que necesitan al usuario

1. Listar primero todas las preguntas, numeradas, una línea cada una.
2. Después, una a una (o hasta 4 si son claras e independientes) con AskUserQuestion.
3. Antes de cada una, una línea de progreso: `[■■■□□□□□] 3/8`.
4. Para cada pregunta: contexto suficiente, la propuesta y cada alternativa con pros y contras.
5. Opciones: la propuesta primero con "(Recomendado)", las alternativas, y "Diferir" y "Rechazar" cuando tengan sentido.
6. Si la pregunta es demasiado abierta para opciones, se discute en el chat.
7. Aplicar o anotar cada respuesta antes de pasar a la siguiente; al final, mostrar la lista de lo diferido.

## Comandos

```bash
pnpm install
pnpm check            # biome, check-tokens, check-i18n, tsc, dependency-cruiser, knip y vitest (sin e2e ni golden)
pnpm test             # vitest, todos los proyectos
pnpm test:golden      # tests que leen capturas reales del oráculo (fixtures/golden)
pnpm test:e2e         # bot headless contra Demonis local (docker)
pnpm test:ui          # Playwright (proyecto ui de apps/web) sobre el build web en Chromium (sprint 39)
pnpm dev              # cliente web en modo desarrollo (alias de dev:web)
pnpm dev:web          # cliente web en http://127.0.0.1:5174 (pasarela ws://127.0.0.1:8090)
pnpm build:web        # apps/web/dist (PIPPOP_GATEWAY, PIPPOP_ASSETS, PIPPOP_KOFI_URL)
pnpm pipeline <etapa> # tools/pipeline (ver sprints de assets)
pnpm bot              # tools/bot, CLI headless
uv run <script.py>    # cualquier script Python auxiliar
```

Servidor de pruebas: `cd ../server && docker compose up -d` (ver `../server/README.md`). Login en `127.0.0.1:1135`, game en `127.0.0.1:15555`, MariaDB en `127.0.0.1:3307`. Cuentas de test en `docs/TESTING.md`.

## Herramientas CLI disponibles en este PC

Comprobado el 9-oct-2026: `uv`, `docker`, `pnpm`, `php`, `composer`, `node` (v24), `java` (21), ImageMagick 7. **No** están instalados: `yq`, `fd`, `sd`, `just`, `task`, `es`, `http`. `jq` está **roto** (el paquete npm no encuentra `commander`): para JSON usa `node -e` o `uv run python`. No uses lo que no esté instalado sin instalarlo antes.

## Sesiones en la nube (Claude Code on the web)

Este proyecto se trabaja **en local**, en el PC del usuario. Una sesión en la nube clona solo este repo
y **no tiene**: `../server` ni `../Demonis` (servidor, BD y retrocliente con los SWF), `assets-out/` (no versionado),
GPU, Docker en marcha, un navegador con ventana (para `test:ui`) ni las capturas del Flash. Además usa Node 22, no la 24.18
fijada.

- **Se puede:** editar código, `pnpm install`, `pnpm check` y los tests unitarios.
- **No se puede:** `pnpm pipeline`, `pnpm test:pipeline`, `pnpm test:e2e`, `pnpm test:ui`,
  `tools/world-review` ni ninguna medida (memoria de vídeo, fps).
- Si la tarea necesita algo de la segunda lista, se hace lo que no dependa de ello, se anota el resto
  como pendiente en el informe del sprint y se pide al usuario seguir en local:
  `claude --teleport <id de sesión>` desde la carpeta del repo, o la app de escritorio, pestaña Code,
  entorno Local. **No se pide subir `Demonis` ni los SWF a GitHub.**
- Lo pendiente en local en cada momento está en el informe del sprint en curso
  (`sprints/reports/sprint-XX.md`, sección «Pendiente»).

## Definición de HECHO (todo sprint)

- [ ] Todos los entregables del sprint existen en las rutas indicadas.
- [ ] `pnpm check` en verde, sin tests saltados (`.skip`, `.only`) ni `@ts-ignore` nuevos.
- [ ] Los tests nombrados en el sprint existen y pasan; el e2e del sprint pasa si lo tiene.
- [ ] Informe en `sprints/reports/sprint-XX.md` con: qué se hizo, comandos ejecutados y su salida resumida, capturas (sprints de UI), desviaciones del contrato y dudas abiertas.
- [ ] Ningún `TODO` sin una línea en `docs/backlog.md`.
- [ ] Commit con un mensaje que empiece por `sprint-XX:`.

## Si te bloqueas

- **No inventes formatos de paquete.** Si el sprint y `docs/research/` no bastan, busca en el Java de Demonis. Si sigue sin estar claro, captura con el oráculo (sprint 01). Si aun así no se resuelve, para y deja la duda en el informe con estado `BLOQUEADO`.
- No "arregles" un test cambiando lo que espera, salvo que el sprint lo diga.
