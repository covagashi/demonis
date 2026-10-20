import { Menu } from "@base-ui/react/menu";
import {
  createContext,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from "react";

import styles from "./ContextMenu.module.css";

export type MenuEntry =
  | {
      type?: "item";
      id: string;
      label: ReactNode;
      icon?: ReactNode;
      /** Entrada inactiva; `reason` explica por qué (maqueta: texto pequeño bajo la entrada). */
      disabled?: boolean;
      reason?: ReactNode;
      onSelect?: () => void;
      /** Entradas de un submenú. */
      submenu?: readonly MenuEntry[];
    }
  | { type: "separator"; id: string };

interface OpenMenu {
  x: number;
  y: number;
  items: readonly MenuEntry[];
  title?: ReactNode;
}

export interface ContextMenuApi {
  /** Abre el menú en coordenadas de pantalla (`clientX`, `clientY`), por ejemplo desde el canvas. */
  openAt(
    x: number,
    y: number,
    items: readonly MenuEntry[],
    title?: ReactNode,
  ): void;
  close(): void;
}

const ContextMenuContext = createContext<ContextMenuApi | null>(null);

function pointAnchor(x: number, y: number) {
  return {
    getBoundingClientRect: () =>
      DOMRect.fromRect({ x, y, width: 0, height: 0 }),
  };
}

function Entries({ items }: { items: readonly MenuEntry[] }): ReactElement {
  return (
    <>
      {items.map((entry) => {
        if (entry.type === "separator") {
          return <Menu.Separator key={entry.id} className={styles.separator} />;
        }
        const body = (
          <>
            {entry.icon !== undefined && (
              <span className={styles.icon} aria-hidden="true">
                {entry.icon}
              </span>
            )}
            <span className={styles.text}>
              {entry.label}
              {entry.disabled === true && entry.reason !== undefined && (
                <small className={styles.reason}>{entry.reason}</small>
              )}
            </span>
          </>
        );
        if (entry.submenu !== undefined) {
          return (
            <Menu.SubmenuRoot key={entry.id}>
              <Menu.SubmenuTrigger
                className={styles.item}
                {...(entry.disabled === undefined
                  ? {}
                  : { disabled: entry.disabled })}
              >
                {body}
                <span className={styles.chevron} aria-hidden="true">
                  ›
                </span>
              </Menu.SubmenuTrigger>
              <Menu.Portal>
                <Menu.Positioner
                  className={styles.positioner}
                  side="right"
                  align="start"
                >
                  <Menu.Popup className={styles.popup}>
                    <Entries items={entry.submenu} />
                  </Menu.Popup>
                </Menu.Positioner>
              </Menu.Portal>
            </Menu.SubmenuRoot>
          );
        }
        return (
          <Menu.Item
            key={entry.id}
            className={styles.item}
            {...(entry.disabled === undefined
              ? {}
              : { disabled: entry.disabled })}
            onClick={() => {
              if (entry.disabled !== true) entry.onSelect?.();
            }}
          >
            {body}
          </Menu.Item>
        );
      })}
    </>
  );
}

/**
 * Menú contextual (sprint 15, T3) sobre Base UI `Menu`. Monta un único menú para la app:
 * `useContextMenu().openAt(x, y, items)` lo abre desde el canvas del mundo y `<ContextMenu>`
 * lo abre con clic derecho sobre un elemento.
 */
export function ContextMenuProvider({
  children,
}: {
  children: ReactNode;
}): ReactElement {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const openAt = useCallback(
    (x: number, y: number, items: readonly MenuEntry[], title?: ReactNode) => {
      setMenu({ x, y, items, ...(title === undefined ? {} : { title }) });
    },
    [],
  );
  const close = useCallback(() => setMenu(null), []);
  const api = useMemo(() => ({ openAt, close }), [openAt, close]);
  return (
    <ContextMenuContext.Provider value={api}>
      {children}
      {menu !== null && (
        <Menu.Root
          key={`${menu.x},${menu.y}`}
          open
          onOpenChange={(open) => {
            if (!open) close();
          }}
        >
          <Menu.Portal>
            <Menu.Positioner
              className={styles.positioner}
              anchor={pointAnchor(menu.x, menu.y)}
              side="bottom"
              align="start"
              sideOffset={0}
            >
              <Menu.Popup className={styles.popup}>
                {menu.title !== undefined && (
                  <div className={styles.title}>{menu.title}</div>
                )}
                <Entries items={menu.items} />
              </Menu.Popup>
            </Menu.Positioner>
          </Menu.Portal>
        </Menu.Root>
      )}
    </ContextMenuContext.Provider>
  );
}

export function useContextMenu(): ContextMenuApi {
  const api = useContext(ContextMenuContext);
  if (api === null)
    throw new Error("useContextMenu: falta <ContextMenuProvider>");
  return api;
}

export interface ContextMenuProps {
  items: readonly MenuEntry[];
  title?: ReactNode;
  children: ReactElement<{ onContextMenu?: (event: MouseEvent) => void }>;
}

/** Abre el menú con clic derecho sobre su hijo. */
export function ContextMenu({
  items,
  title,
  children,
}: ContextMenuProps): ReactElement {
  const { openAt } = useContextMenu();
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: el clic derecho es un atajo; el hijo conserva su papel y su teclado
    <div
      className={styles.trigger}
      onContextMenu={(event) => {
        event.preventDefault();
        openAt(event.clientX, event.clientY, items, title);
      }}
    >
      {children}
    </div>
  );
}
