# Demonis — monorepo

Port de **Demonis** (servidor privado de Dofus Retro 1.43.7, versión 1.8.60) a
una pila moderna:

| Original (`Demonis/`)                      | Nuevo                        | Estado                                   |
| ------------------------------------------ | ---------------------------- | ---------------------------------------- |
| Servidor Java (`01-login`, `02-game`)      | `server/` (Kotlin, Gradle)   | Conversión mecánica terminada (0 `.java`) |
| Panel web PHP en francés (`04-Management`) | `server/management-web/` (TS) | Portado; textos aún en francés           |
| Cliente Flash/Electron (`03-retro`)        | `client/` (TS, Electron, Pixi) | En curso: sprints 00 a 13 de 32         |

## Carpetas

```
server/           Servidor Kotlin (game + login), panel de administración y smoke tests.
                  Lee server/README.md y server/MIGRATION.md.
client/           Cliente de escritorio sin Flash. pnpm workspace propio.
                  Lee client/AGENTS.md y client/sprints/README.md.
Demonis/          Distribución original 1.8.60 tal cual (Java, Flash, PHP, dumps).
                  Casi todo está fuera de git (4,7 GB); ver abajo.
.github/          CI: client-check.yml (pnpm check del cliente).
```

### `Demonis/`: qué está en git y qué no

Solo se versiona el código fuente que sirve de referencia: el Java de
`01-login/src` y `02-game/src` (fuente de verdad del protocolo, el cliente lo
cita por `archivo:línea`), el SQL de migraciones, el PHP de
`04-Management/Web/public` y los scripts PowerShell. El resto se ignora y hay
que copiarlo a mano en un clon nuevo:

- `Demonis/03-retro/` (3,1 GB): cliente Electron con los SWF. Lo necesita
  `client/tools/pipeline` como entrada (ruta por defecto
  `../Demonis/03-retro/resources/app/retroclient`, relativa a `client/`).
- `Demonis/00-kit/db-1.43.7/` (269 MB): dumps de referencia de MariaDB.
- `Demonis/00-kit/outils/` (624 MB): instaladores de Java y WampServer.
- `Demonis/04-Management/Web/public/assets/` (676 MB): vídeos e imágenes del panel.

Origen: ZIP `Demonis-Sources-Client-1.8.60-2026-10-06.zip` en
`una carpeta compartida de la LAN`.

## Arranque rápido

```bash
# Servidor
cd server
docker compose up -d mariadb          # MariaDB en :3307; importar dumps (ver docker-compose.yml)
./gradlew :login:runLogin             # :1135 + :6667
./gradlew :game:runGame               # :5555

# Panel de administración
cd server/management-web && npm install && npm run dev   # :8080

# Cliente
cd client && pnpm install && pnpm check && pnpm dev
```

## Historia

Este repo nace el 14-oct-2026 de la unión de tres carpetas separadas:
`demonis-kotlin` (GitHub `covagashi/demonis-kotlin`), `demonis-cliente`
(GitHub `covagashi/demonis-cliente`) y la distribución original descomprimida.
Los dos repos antiguos tenían un único commit cada uno; sus `.git` están
guardados como bundles en `~/codigo/_backup-git-demonis-2026-10-14/` y
siguen en GitHub.

## Hoja de ruta

El servidor va primero: `server/sprints/README.md` tiene la tabla S00 a S06 y
el porqué. El primer sprint, `server/sprints/sprint-S00-entorno-docker.md`,
monta el Docker completo con el servidor Kotlin y desbloquea los sprints del
cliente que están en `PARCIAL` por falta de servidor (01 a 04, 11 a 13).
Después se sigue con el cliente desde el sprint 14 (`client/sprints/README.md`).

## Cabos sueltos detectados al unir

- `client/AGENTS.md` y varios sprints dicen que el servidor es el Java de
  `../Demonis` y que se arranca con `cd ../Demonis && docker compose up`. En
  esta copia `Demonis/` no tiene ningún `docker-compose.yml`; el que existe
  es `server/docker-compose.yml` y solo levanta MariaDB. Hay que decidir si el
  cliente se prueba contra el Java original o contra el Kotlin de `server/`
  (el port es mecánico y conserva el protocolo, así que debería dar igual).
- `client/docs/server-issues.md` apunta a líneas del Java original. Siguen
  siendo válidas porque el Java está versionado en `Demonis/`.
- `server/management-web` usa `npm` con rangos `^`; `client/` usa `pnpm` con
  versiones exactas. No se ha unificado.
- Puertos: `server/README.demonis.md` habla del game en :5557 (dev) y
  `client/AGENTS.md` del game en :15555. El `config.properties.example` manda.
