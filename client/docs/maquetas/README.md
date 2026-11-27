# Maquetas aprobadas de la interfaz (Pippop)

El usuario aprobó estas maquetas entre el 17 y el 20 de octubre de 2026 (de la v3 a la v15). Son la
referencia visual de los paneles del cliente: **cuando una maqueta de aquí y el texto de un sprint no
coinciden, manda la maqueta**, salvo en datos de protocolo, que siguen saliendo del Java de Demonis.
Cada sprint afectado enlaza sus capturas en la sección «Maqueta aprobada».

- `capturas/`: una captura por pantalla y estado, a 1248×780 (el lienzo lógico de 1280×800 a escala 0,975).
- `fuente/`: el HTML y el JavaScript de la maqueta, con las medidas, colores y comportamientos exactos.
  Es código de referencia, no del cliente: no se importa ni se copia tal cual (React + CSS Modules con
  tokens, sprint 15). Los datos y las imágenes que monta (`img.json`, `win/`, `spr/`, `npc/`…) salen
  de los SWF y del dump con `fuente/tools/` y no se versionan (ver «Cómo regenerarla»).

## Decisiones globales

- **Marca:** el servidor se llama **Pippop** (logo de texto «Pippop» en el inicio de sesión). Demonis es el
  servidor de base; las clases modernas se etiquetan «Demonis».
- **Estilo:** rehacer el cliente Flash de Dofus con sus assets originales, no un juego nuevo ni una web:
  madera, pergamino y naranja, Verdana. Rechazados: estética de landing page, paneles oscuros con borde
  turquesa, estilo de juguete y copias de otros servidores.
- **PC primero** (lienzo de 1280×800); la adaptación a móvil es posterior.
- **Paleta:** la del sprint 15 (`--c-wood-*`, `--c-parch-*`, `--c-line`, `--c-accent`, `--c-accent-soft`,
  `--c-accent-gold`, `--c-text*`, `--c-danger`). La maqueta añade estos colores, que el sprint 15 crea como
  tokens:

| Token propuesto | Valor | Uso en la maqueta |
|---|---|---|
| `--c-field` | `#FFFDF3` | Fondo de campos de texto, números y búsquedas |
| `--c-selected` | `#FFF6E0` | Fondo de fila, tarjeta o respuesta seleccionada (con borde `--c-accent`) |
| `--c-ok` | `#3E9B3A` (oscuro `#2C6B28`) | En línea, objetivo hecho, insignia de PM, receta reconocida (sustituye al provisional `#3E7B27`) |
| `--c-ok-bg` | `#E6F0D8` | Fondo de bloque correcto (receta reconocida, intercambio validado) |
| `--c-danger-bg` | `#F6DFD6` | Fondo de bloque erróneo (combinación desconocida, ingrediente que falta, recaudador atacado) |
| `--c-info` | `#2F6DB0` | Marcadores de misión en el mapa, coordenadas de objetivo, sexo masculino |
| `--c-female` | `#9A3F8F` | Sexo femenino en la creación |
| `--c-hp-ring` | `#C8372B` (relleno del corazón de `#F0533F` a `#A32418`) | Anillo y corazón de vida del HUD |

## Pantallas

| Pantalla | Versión | Sprint | Capturas | Fuente |
|---|---|---|---|---|
| Creación de personaje | v3, 17-oct | 15 (T7) | `15-creacion` | `template.html` (`#scr-crear`) |
| Inicio de sesión | v4, 17-oct | 15 (T6) | `15-login-{normal,conectando,error,baneada,cola,servidor-caido}` | `#scr-login` |
| Elección de servidor | v5, 17-oct | 15 (T6) | `15-servidores-{varios,uno,vacio}` | `#scr-srv` |
| Personajes | v6, 17-oct | 15 (T7) | `15-personajes-{tres,cinco,vacio,cargando,error}` | `#scr-pj` |
| HUD (chat flotante) | v8, 17-oct | 16 | `16-hud-{mundo,combate,barra-vacia,chat-vacio}` | `#scr-hud` |
| Ficha, inventario y hechizos | v9, 18-oct | 21 | `21-ficha-inventario`, `21-hechizos` | `win/ventanas.js` |
| Combate (con buffs) | v10, 18-oct | 18 | `18-combate-{colocacion,turno,victoria,derrota}` | `fight/combate.js` |
| Diálogos con PNJ | v11, 20-oct | 22 | `22-dialogo-{kelog,sacerdote}`, `22-menu-pnj` | `npc/dialogos.js` |
| Oficios | v12, 20-oct | 21 | `21-oficios-{recetas,recoleccion}` | `job/oficios.js` |
| Taller | v12, 20-oct | 24 | `24-taller-{yunque,horno}` | `job/oficios.js` |
| Misiones | v13, 20-oct | 29 | `29-misiones` | `menu/menus.js` |
| Mapa del mundo | v13, 20-oct | 24 | `24-mapa-del-mundo` | `menu/menus.js` |
| Amigos y gremio | v13, 20-oct | 23 | `23-amigos`, `23-gremio` | `menu/menus.js` |
| Opciones y atajos | v13, 20-oct | 30 | `30-opciones` | `menu/menus.js` |
| Mercadillo | v14, 20-oct | 25 | `25-mercadillo`, `25-mercadillo-venta` | `shop/comercio.js` |
| Tienda de PNJ, banco e intercambio | v14, 20-oct | 22 | `22-tienda-pnj`, `22-banco`, `22-intercambio` | `shop/comercio.js` |
| Monturas, establo y cercado | v15, 20-oct | 24 | `24-montura`, `24-establo-cercado` | `ride/monturas.js` |
| Modo mercante | v15, 20-oct | 22 (hoy en el backlog) | `22-modo-mercante`, `22-tienda-mercante` | `ride/monturas.js` |
| HUD flotante, mundo y combate (sustituye a la v8 y a la v10) | v16b, 12-nov | 54 | `54-mundo`, `54-mundo-chat`, `54-mundo-ficha-menu`, `54-mundo-rueda-objetos`, `54-combate-{colocacion,mi-turno,turno-ajeno,ficha-rueda}` | `hud-v16.html` (los `%%...%%` son imágenes que monta `~/pippop-maquetas/hud16/build.mjs`) |
| Interfaz Cupertino y HUD B (sustituye a la v16b; aprobada el 27-nov) | v18, 27-nov | 65 | `65-conexion`, `65-mundo`, `65-mundo-escribiendo`, `65-mundo-objetos-ventana`, `65-combate`, `65-hechizos`, `65-hechizos-movil`, `65-componentes`, `65-tipografia` | `hud-v18.html` (tabla «antes y después» incluida en el propio documento) |

## Assets que piden las maquetas

Todo sale de `Demonis/03-retro` por el pipeline (nada de Flash en ejecución). Lo que el pipeline aún no
produzca se anota en `docs/backlog.md` con el sprint que lo necesita.

| Asset | Origen en el retrocliente | Lo usan |
|---|---|---|
| Ilustraciones del carrusel del login | `loadingbanners/` | 15 |
| Arte de cada servidor | `clips/artworks/servers/<id>.swf` (Pippop usa el del 2) | 15 |
| Ilustraciones de clase | `clips/artworks/breeds/slide/<clase><sexo>.swf`, sprite `illu`; modernas en `demonis/images/personnage/portraits/` | 15 |
| Muñeco teñible del personaje y de la montura | `clips/sprites/<gfx>.swf` con zonas de color (`applyColor`; en monturas `c_peau`, `c_ray`, `c_patte`) | 15, 16, 21, 24 |
| Retrato del PNJ en el diálogo | `clips/artworks/big/<gfx>.swf` (la forma grande; el campo `art` del dump no sirve) | 22 |
| Iconos de objeto | `clips/items/<tipo>/<gfx>.swf` | 16, 21, 22, 24, 25 |
| Iconos de hechizo | `clips/spells/` (los del HUD de la v8) | 16, 18, 21 |
| Medallones de oficio | `clips/jobs/<g>.swf` (`g` de lang `jobs`) | 21, 24 |
| Mapa del mundo | casillas de lang `maps` (`MA.m` x, y, `sa`; `MA.sa`; `MA.a`), dibujado en canvas | 24 |

## Cómo regenerarla

En una máquina con `Demonis/` completo: copiar `fuente/` a una carpeta de trabajo, generar los datos con
`fuente/tools/` (cada script dice en su primera línea qué lee y qué escribe; necesitan JPEXS de
`Demonis/00-kit/outils/` y `uv run --with numpy --with pillow` para `pack.py`) y montar con
`tools/build.py`, que escribe `pippop-maquetas.html` autocontenido (unos 14 MB). La copia de trabajo de
octubre de 2026 está en `~/pippop-maquetas` de la máquina del usuario.
