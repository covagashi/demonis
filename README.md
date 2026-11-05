# Demonis — monorepo

Port de **Demonis** (servidor privado de Dofus Retro 1.43.7) a una pila moderna.
El port de `server/` parte de la versión 1.8.60; la referencia de `Demonis/` es
ya la 1.8.102 y el delta Java entre ambas aún no está portado:

| Original (`Demonis/`)                      | Nuevo                        | Estado                                   |
| ------------------------------------------ | ---------------------------- | ---------------------------------------- |
| Servidor Java (`01-login`, `02-game`)      | `server/` (Kotlin, Gradle)   | Conversión mecánica terminada (0 `.java`) |
| Panel web PHP en francés (`04-Management`) | Se usa el PHP de upstream      | Adaptarlo a Docker es el sprint S06; el port TS de `server/management-web/` está congelado |
| Cliente Flash/Electron (`03-retro`)        | `client/` (TS, Pixi, navegador desde el sprint 43) | `v1.0.0` (1-nov-2026); reabierto el 2-nov |

## Carpetas

```
server/           Servidor Kotlin (game + login), panel de administración y smoke tests.
                  Lee server/README.md y server/MIGRATION.md.
client/           Cliente web sin Flash (Electron se retiró en el sprint 43). pnpm workspace propio.
                  Lee client/AGENTS.md.
ferinia/          Notas para Ferinia, el juego vendible; lo único pendiente.
Demonis/          Distribución original 1.14.8 tal cual (Java, Flash, PHP, dumps,
                  Demonis Studio). Casi todo está fuera de git (27 GB); ver abajo.
.github/          CI: client-check.yml (pnpm check del cliente).
```

### `Demonis/`: qué está en git y qué no

Solo se versiona el código fuente que sirve de referencia: el Java de
`01-login/src` y `02-game/src` (fuente de verdad del protocolo, el cliente lo
cita por `archivo:línea`), el SQL de migraciones, el PHP de
`04-Management/Web/public`, los scripts PowerShell y los changelogs
`CHANGEMENTS-*.md`. El resto se ignora y hay
que copiarlo a mano en un clon nuevo:

- `Demonis/03-retro/` (14 GB): cliente Electron con los SWF. Lo necesita
  `client/tools/pipeline` como entrada (ruta por defecto
  `../Demonis/03-retro/resources/app/retroclient`, relativa a `client/`).
- `Demonis/00-kit/db-1.43.7/` (279 MB): dumps de referencia de MariaDB.
- `Demonis/00-kit/outils/` (731 MB): instaladores de Java y WampServer.
- `Demonis/04-Management/Web/public/assets/` (693 MB): vídeos e imágenes del panel.
- `Demonis/04-Management/Tools/` (11 GB): Demonis Studio y sus dependencias.

Origen: ZIP `Demonis-Client-Serveur-Studio-1.14.8-2026-10-23.zip` (3-nov-2026),
guardado en `~/Descargas/demonis-1.14.8/` de la Ally. La 1.8.102 está apartada en
`~/Descargas/Demonis-1.8.102-backup/` y venía de
`Demonis-Client-Serveur-Studio-1.8.102-2026-10-15.zip`. La 1.8.60 venía de `Demonis-Sources-Client-1.8.60-2026-10-06.zip` en
`una carpeta compartida de la LAN`.

## Arranque rápido

```bash
# Servidor (MariaDB con los dumps + login :1135 + game :15555), ver server/README.md
cd server
printf 'DEMONIS_UID=%s\nDEMONIS_GID=%s\n' "$(id -u)" "$(id -g)" > .env
docker compose up -d --build
tools/smoke/run_all_demonis.sh

# Panel de administración
cd server/management-web && npm install && npm run dev   # :8080

# Cliente
cd client && pnpm install && pnpm check && pnpm dev   # cliente web en http://127.0.0.1:5174
```

## Historia

Este repo nace el 14-oct-2026 de la unión de tres carpetas separadas:
`demonis-kotlin` (GitHub `covagashi/demonis-kotlin`), `demonis-cliente`
(GitHub `covagashi/demonis-cliente`) y la distribución original descomprimida.
Los dos repos antiguos tenían un único commit cada uno; sus `.git` están
guardados como bundles en `~/codigo/_backup-git-demonis-2026-10-14/` y
siguen en GitHub.

## Hoja de ruta

La `v1.0.0` (1-nov-2026) cierra la reproducción de Demonis. Desde el 3-nov-2026
Pippop se queda tal cual y pasa a jugarse solo en el navegador: pasarela WebSocket,
cliente web, assets por HTTP, equipos modestos y retirada de Electron (hecha en el sprint 43). El plan está en `docs/hoja-de-ruta.md`. Los sprints 00
a 34 siguen en el historial de git, en el commit `88e2ac72` y anteriores.

## Cabos sueltos detectados al unir

- Decidido en el sprint S00: el cliente se prueba contra el Kotlin de `server/`
  en Docker. El Java de `Demonis/` queda solo como referencia para citar.
- `client/docs/server-issues.md` apunta a líneas del Java original. Siguen
  siendo válidas porque el Java está versionado en `Demonis/`.
- `server/management-web` usa `npm` con rangos `^`; `client/` usa `pnpm` con
  versiones exactas. No se ha unificado.
- Puertos: en Docker el game va en :15555 (lo que espera el cliente). El
  `config.properties.example` del game sigue diciendo :5555 y
  `server/README.demonis.md` habla de :5557 en dev; valen para arranques sin Docker.
