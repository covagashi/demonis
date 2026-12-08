# kotlin-demonis: instrucciones para agentes

Tres partes, cada una con sus propias reglas. Lee la de la parte que toques:

| Carpeta                   | Reglas                                   | Herramientas                     |
| ------------------------- | ---------------------------------------- | -------------------------------- |
| `server/` (game, login)   | `server/MIGRATION.md` | Gradle, Java 21, `./gradlew build detekt`; Docker con `docker compose up -d` |
| `server/management-web/`  | Congelado desde el 15-oct-2026: el panel vuelve a ser el PHP de `Demonis/` (ver el S06 en el historial de git) | Node 24, `npm run check` |
| `client/`                 | `client/AGENTS.md` (manda sobre todo)    | pnpm 10, Node 24, `pnpm check`   |
| `Demonis/`                | Solo lectura. Es la distribución original | No se toca sin permiso del usuario |

## Reglas comunes

- Desde el 3-nov-2026 kotlin-demonis se queda como está (Dofus Retro tal cual, `v1.0.0`) y pasa
  a jugarse solo en el navegador. El plan está en `docs/hoja-de-ruta.md`; los sprints, en
  `client/sprints/` (y en `server/sprints/` cuando toquen solo el servidor).

- Prosa dirigida al usuario en español correcto, con tildes. Sin guiones largos
  ni emojis.
- Cada parte se ejecuta desde su propia carpeta (`cd server`, `cd client`). No
  hay build ni tests a nivel raíz.
- El servidor de pruebas es el Docker de `server/` (`docker compose up -d`): MariaDB en
  `127.0.0.1:3307`, login en `:1135`, game en `:15555`. Ver `server/README.md`.
- Las rutas `../Demonis/...` que aparecen en `client/` se resuelven desde
  `client/` y siguen funcionando: `Demonis/` está en la raíz del monorepo.
- `Demonis/` está entera fuera de git, igual que todas las imágenes salvo los
  iconos de la web (ver `README.md`): el repo es público y no puede llevar
  código de Demonis ni arte de Ankama. Si falta algo de `Demonis/`, pídeselo
  al usuario; no lo busques en GitHub. Nunca fuerces con `git add -f` una
  imagen o un fichero de `Demonis/`.
- Finales de línea LF en todo el repo (`.gitattributes`), salvo `.bat`/`.cmd`.
- Commits con prefijo de la parte: `server:`, `client:`, `management-web:`,
  `repo:`. El cliente además sigue su convención `sprint-XX:`.
