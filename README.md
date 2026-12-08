# kotlin-demonis

> **Aviso.** Proyecto de aficionados, sin relación con Ankama.
> Dofus y Dofus Retro son marcas de Ankama Games. Este repositorio no incluye
> el cliente del juego ni sus gráficos, sonidos o SWF, ni la distribución de
> Demonis: hay que tener una copia propia de ambos (ver «`Demonis/`» más abajo).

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
Demonis/          Distribución original 1.14.8 (Java, Flash, PHP, dumps, Demonis
                  Studio). Fuera de git; ver abajo.
.github/          CI: client-check.yml (pnpm check) y server-check.yml (Gradle).
```

### `Demonis/`: fuera de git

`Demonis/` es la distribución original de Demonis (servidor Java, cliente Flash
dentro de Electron, panel PHP, dumps de MariaDB y Demonis Studio). No es de este
proyecto ni trae licencia, así que no se versiona nada de ella. Para trabajar
hay que copiarla en la raíz del clon:

- `Demonis/01-login/src` y `Demonis/02-game/src`: Java de referencia. El
  cliente y los documentos lo citan por `archivo:línea` y las auditorías de
  `server/tools/audit` comparan con él (en CI se omiten si no está).
- `Demonis/03-retro/` (14 GB): cliente Electron con los SWF. Lo necesita
  `client/tools/pipeline` como entrada (ruta por defecto
  `../Demonis/03-retro/resources/app/retroclient`, relativa a `client/`).
- `Demonis/00-kit/db-1.43.7/` (279 MB): dumps de referencia de MariaDB.
- `Demonis/04-Management/`: panel PHP que monta el Docker de `server/`.

Origen: ZIP `Demonis-Client-Serveur-Studio-1.14.8-2026-10-23.zip` (3-nov-2026).
La 1.8.102 venía de `Demonis-Client-Serveur-Studio-1.8.102-2026-10-15.zip` y la
1.8.60, de `Demonis-Sources-Client-1.8.60-2026-10-06.zip`.

### Imágenes fuera de git

Las capturas del Flash, los fixtures visuales, los snapshots de Playwright y
Ladle y las imágenes de los informes de sprint reproducen arte de Ankama, así
que tampoco se versionan (`.gitignore` ignora todas las imágenes salvo los
iconos de `client/apps/web/public/icons`). Los tests visuales se ejecutan en
local, con los assets generados por el pipeline a partir de los SWF; en un clon
nuevo hay que regenerar sus referencias con `--update-snapshots`.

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
Los dos repos antiguos tenían un único commit cada uno.

## Hoja de ruta

La `v1.0.0` (1-nov-2026) cierra la reproducción de Demonis. Desde el 3-nov-2026
kotlin-demonis se queda tal cual y pasa a jugarse solo en el navegador: pasarela WebSocket,
cliente web, assets por HTTP, equipos modestos y retirada de Electron (hecha en el sprint 43). El plan está en `docs/hoja-de-ruta.md`. Los sprints 00
a 34 siguen en el historial de git, en el commit `5a57c617` y anteriores.

## Cabos sueltos detectados al unir

- Decidido en el sprint S00: el cliente se prueba contra el Kotlin de `server/`
  en Docker. El Java de `Demonis/` queda solo como referencia para citar.
- `client/docs/server-issues.md` apunta a líneas del Java original de la
  1.14.8; hace falta la copia local de `Demonis/` para seguirlas.
- `server/management-web` usa `npm` con rangos `^`; `client/` usa `pnpm` con
  versiones exactas. No se ha unificado.
- Puertos: en Docker el game va en :15555 (lo que espera el cliente). El
  `config.properties.example` del game sigue diciendo :5555 y
  `server/README.demonis.md` habla de :5557 en dev; valen para arranques sin Docker.

## Licencia

El código propio de este repositorio (`server/`, `client/`, `docs/` y la raíz)
se publica con la [GNU Affero General Public License v3.0](LICENSE): quien
monte un servidor público con una versión modificada debe ofrecer su código.

Dos salvedades:

- `server/` es un port a Kotlin del servidor Java de Demonis y
  `server/starloco/` es una reescritura en Kotlin de
  [StarLoco-Game](https://github.com/StarLoco/StarLoco-Game). Los derechos de
  esas partes de origen siguen siendo de sus autores y la AGPL solo cubre lo
  añadido aquí.
- Los datos del juego que aparecen en fixtures, tablas de traducción y
  catálogos (textos, mapas, hechizos) son de Ankama y no quedan cubiertos por
  la licencia.
