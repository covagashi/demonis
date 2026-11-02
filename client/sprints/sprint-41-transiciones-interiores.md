# Sprint 41: transiciones, cámara e interiores

**Estado:** PENDIENTE. Fase F4. **Depende de:** sprint 40.
**Ejecutor:** OPUS para la cámara; SONNET para casos y tests.

## Objetivo

Que moverse por el mundo se sienta continuo y que lo que no puede ser continuo (interiores,
mazmorras, zonas aisladas) tenga una transición limpia.

## Tareas

- **T1. Cámara** que sigue al personaje con suavizado y límites de región; zoom conservado al cruzar mapas.
- **T2. Caminos entre mapas.** Clic en una celda de un mapa vecino: el cliente pide el camino hasta el
  borde y el cruce sin pararse (el servidor sigue cambiando de mapa por debajo).
- **T3. Interiores y mazmorras** siguen mapa a mapa, con fundido; lista de qué subáreas son continuas.
- **T4. Costuras restantes** del informe del sprint 38: arreglo automático donde se pueda (altura,
  relleno de suelo) y lista de bordes que piden revisión manual (fase F7).

## Comprobaciones

- e2e: cruzar Astrub de punta a punta con un clic por mapa sin pantallas negras.
- Entrar y salir de un interior.
- `pnpm check` en verde.
