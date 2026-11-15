# Informe del sprint 58: subida de texturas al entrar al mundo

**Estado:** HECHO (15-nov-2026). Las páginas de atlas de sprites y baldosas se decodifican y
premultiplican en un grupo de workers y llegan a la GPU como bytes: la subida de una página de
2052×2096 baja de 12,4 a 2,4 ms de hilo bloqueado (sin freno) y la tarea más larga de la entrada al
mundo, de 640 a 730 ms a 410 a 490 ms con la CPU a 4x. Hecho por el orquestador en directo, tras el
«continua» del usuario al cierre del 57.

## T1: medida

Reparto de las 1466 páginas publicadas de `sprites/`, `riders/` y `creatures/`: 970 de hasta 1024 px
de lado, 214 de hasta 2048 y 282 de hasta 4096 (la mayor, 4096×4096: 67 MB en RGBA). Mediana de 0,48
Mpx; el 10 % pasa de 11,8 Mpx.

Coste de subir una página en Chromium (Ally, GPU por Vulkan, máquina tranquila, sin freno, mediana de
5 con `gl.finish`):

| Página | `ImageBitmap` (Pixi hoy) | Bytes premultiplicados | Bytes premultiplicados al subir | Decodificar en el worker |
|---|---|---|---|---|
| 792×856 | 2,6 ms | 0,3 | | 15 ms |
| 2052×2096 | 12,4 ms | 2,4 | | 121 ms |
| 4064×4052 | 48,3 ms | 6,8 a 11,9 | 124 ms | 283 ms |

- Con `ImageBitmap`, Chromium lee los píxeles de vuelta para subirlos: da igual la combinación de
  `premultiplyAlpha`, `colorSpaceConversion` y `UNPACK_PREMULTIPLY_ALPHA_WEBGL` (de 18 a 78 ms con la
  de 4K en otra pasada).
- Con bytes, lo caro es premultiplicar al subir (124 ms); premultiplicados de antemano suben a la
  velocidad de la memoria.
- Subir por franjas de 256 filas en varios fotogramas deja la peor franja en 4,4 ms (bitmap) o 1,4 ms
  (bytes), pero alarga la carga y pide subir a mano; no hizo falta.

## T2 y T3: la vía elegida

- `pageTextureWorker.ts` (0,7 KB en el build): `createImageBitmap`, `OffscreenCanvas` y
  `getImageData`, premultiplica (`premultiply.ts`, `c * a / 255` redondeado) y transfiere el buffer.
  Tres workers en turno, porque la entrada al mundo pide unas diez páginas a la vez.
- `pageTextures.ts`: `loadPageTexture(url)` y `releasePageTexture(url)`, que usan los cargadores por
  defecto de sprites y de baldosas en lugar de `Assets.load` y `Assets.unload`. La misma promesa por
  URL hasta liberarla, como `Assets`.
- **Fallo de Pixi:** el subidor de `BufferImageSource` para WebGL usa `source.width`, que es lógico; con
  la resolución 2 que fija `Spritesheet` (`meta.scale`) subía media fila por fila y las páginas salían
  a rayas. Las páginas son `PageSource` (subclase con su propio `uploadMethodId`) y se registra un
  subidor con `pixelWidth` (`ExtensionType.TextureUploaderWebGL`); para WebGPU se registra el de Pixi,
  que ya lo hacía bien.
- El lienzo 2D de Pixi trata los bytes como no premultiplicados: con ese renderizador (Firefox sin
  WebGL) `WorldView` y la vista previa de personaje llaman a `usePageBitmaps(true)` y se sigue con
  `Assets`. También sin `Worker` u `OffscreenCanvas`, o si un worker no arranca.
- Memoria: la misma que antes (el buffer en lugar del `ImageBitmap` que guardaba Pixi), aunque ahora
  cuenta en el montón de JS. Pixi conserva el recurso y puede volver a subirlo si se pierde el contexto.

A/B de la entrada al mundo (`first-load.mjs --cpu 4 --runs 3`, tres pares alternando builds, máquina
tranquila):

| | Máxima en frío | Máxima en caliente | Suma en frío |
|---|---|---|---|
| Antes | 636 a 681 ms | 691 a 731 ms | 4517 a 4633 ms |
| Con bytes | 406 a 421 ms | 438 a 488 ms | 4566 a 4641 ms |

La suma no baja: la decodificación sale del hilo principal, pero lo que queda en la tarea más larga es
React montando la interfaz del mundo (`react-dom`, perfil de `--cpu-profile`), no las texturas. La
subida total medida con un `texImage2D` instrumentado baja de 510 a 224 ms con la CPU a 4x.

## Navegadores

`browsers.mjs`: Chromium (WebGL 2, páginas de bytes), Firefox (lienzo 2D, `Assets`) y WebKit (WebGL 2,
páginas de bytes con `OffscreenCanvas` en el worker) en verde, con el mundo de Astrub bien dibujado.

## Comprobaciones

```text
pnpm check                                    515 ficheros, 4400 tests, en verde
pnpm test:ui -- --trace off                   121 de Ladle y 188 de 188 (21,6 min)
first-load.mjs --cpu 4 (A/B de arriba)        Caddy local en :8099 y el Docker de server/
browsers.mjs (tres motores)                   en verde
```

## Pendiente

- El montaje de la interfaz del mundo en React (unos 400 ms con la CPU a 4x en una tarea), sin sprint.
- Safari a mano en un dispositivo real (sprints 54 y 55).
