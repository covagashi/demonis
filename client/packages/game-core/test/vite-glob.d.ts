// Tipado minimo de import.meta.glob (Vite) para los tests. No se depende de `vite/client`
// para no anadir una dependencia directa al paquete.
interface ImportMeta {
  glob(
    pattern: string,
    options: { query: string; import: string; eager: true },
  ): Record<string, unknown>;
}
