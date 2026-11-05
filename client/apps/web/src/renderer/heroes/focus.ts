/**
 * Foco del mundo (sprint 19, T6): tras cambiar de héroe, el teclado vuelve al contenedor del
 * canvas. Nunca dispara eventos de ratón (ni `click` ni `mousedown`).
 */

let worldContainer: HTMLElement | null = null;

/** Registra el contenedor del canvas (`WorldHost`); devuelve la función que lo desregistra. */
export function registerWorldContainer(el: HTMLElement | null): () => void {
  worldContainer = el;
  if (el !== null && !el.hasAttribute("tabindex")) el.tabIndex = -1;
  return () => {
    if (worldContainer === el) worldContainer = null;
  };
}

/** Da el foco al contenedor del canvas sin desplazar la página. `false` si no hay contenedor. */
export function focusWorld(): boolean {
  const el = worldContainer;
  if (el === null) return false;
  if (!el.hasAttribute("tabindex")) el.tabIndex = -1;
  el.focus({ preventScroll: true });
  return true;
}
