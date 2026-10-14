# server/ — servidor Demonis en Kotlin

Parte servidor del monorepo (ver `../README.md`). Es la unificación de los dos
repos que Devin dejó separados (`demonis-kotlin` + `dofus-kotlin`):

- **`game/` y `login/`** — servidor Demonis 1.8.60 (Dofus Retro 1.43.7) portado
  de Java a Kotlin. Ver `README.demonis.md` y `MIGRATION.md`. La conversión por
  lotes ha terminado: quedan 0 `.java` y 587 `.kt`. La fase de idiomatización
  (Kotlin "bonito") está pendiente. El Java original sigue en `../Demonis/01-login`
  y `../Demonis/02-game` como referencia.
- **`management-web/`** — panel de administración Demonis (antes PHP en
  `../Demonis/04-Management/Web`) portado a TypeScript + Node, con la lógica de
  los scripts PowerShell de operación integrada. Ver `management-web/README.md`.
  Los textos siguen en francés; la traducción al español está pendiente.
- **`starloco/`** — copia de referencia del servidor StarLoco 1.39 (todo Kotlin,
  historia completa en el repo `dofus-kotlin`, congelado en GitHub). Sirve como
  base canónica de código Kotlin ya probado: cuando una feature de Demonis
  necesite reescribirse en Kotlin idiomático, se mira primero cómo lo resuelve
  StarLoco aquí. No forma parte del build de Gradle.

## Layout

```
game/            — game server Demonis (:5555, protocolo 1.43.7)
login/           — login server Demonis (:1135, :6667)
management-web/  — panel de administración (TypeScript, :8080)
tools/smoke/     — smoke tests headless (Python, sin dependencias)
starloco/        — referencia StarLoco 1.39 Kotlin (excluida del build)
docker-compose.yml — MariaDB (:3307); los dumps viven fuera del repo
```

## Build & run

Todo desde esta carpeta (`cd server`):

```bash
./gradlew build                 # java+kotlin joint, Java 21 toolchain
docker compose up -d mariadb
./gradlew :login:runLogin
./gradlew :game:runGame
```
