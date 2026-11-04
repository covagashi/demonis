/**
 * Entrada del cliente web (sprint 36): instala `window.dc` con el puente del navegador y carga el
 * mismo renderer que la app de escritorio. El orden de los `import` es el de evaluación: el
 * puente existe antes de que `main.tsx` lea `window.dc`.
 */

import "./install";
import "../../desktop/src/renderer/main";
