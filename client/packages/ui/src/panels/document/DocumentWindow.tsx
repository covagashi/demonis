/**
 * Documentos del mundo (sprint 47, H16; `DocumentBook`, `DocumentParchment` y `DocumentRoadSign` del
 * Flash): carteles de camino, libros, pergaminos y pistas que abre `dCK<id>_<versión>`. El texto
 * sale de `data/docs-es.json` (etapa `docs` del pipeline, SWF `data/docs/es_*.swf`). Cerrar manda
 * `dV`. El HTML de las páginas es el del Flash: se pinta solo con `p`, `b`, `i`, `u`, `br` y `font`
 * (color), sin atributos de otro tipo.
 */

import {
  createElement,
  Fragment,
  type ReactElement,
  type ReactNode,
  useState,
} from "react";

import { Button } from "../../components/Button";
import { Window } from "../../components/Window";
import { t } from "../../i18n";
import styles from "./DocumentWindow.module.css";

export interface DocumentEntry {
  type: string;
  title: string;
  subtitle: string;
  author: string;
  style: number;
  pages: readonly string[];
}

export interface DocumentWindowProps {
  /** Documento abierto, o `null` si no se encuentra en el catálogo. */
  doc: DocumentEntry | null;
  onClose: () => void;
}

const ALLOWED = new Set(["p", "b", "i", "u", "br", "font"]);

function toNodes(node: Node, key: string): ReactNode {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent;
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  const el = node as Element;
  const tag = el.tagName.toLowerCase();
  const children = Array.from(el.childNodes).map((c, i) =>
    toNodes(c, `${key}.${i}`),
  );
  if (!ALLOWED.has(tag)) return createElement(Fragment, { key }, children);
  if (tag === "br") return createElement("br", { key });
  if (tag === "font") {
    const color = el.getAttribute("color");
    const style =
      color !== null && /^#[0-9a-f]{6}$/iu.test(color) ? { color } : undefined;
    return createElement("span", { key, style }, children);
  }
  const cls = tag === "p" ? el.getAttribute("class") : null;
  return createElement(
    tag,
    { key, className: cls === "n" || cls === "s" ? styles[cls] : undefined },
    children,
  );
}

/** HTML de una página del Flash a nodos de React, sin `dangerouslySetInnerHTML`. */
export function DocumentPage({ html }: { html: string }): ReactElement {
  const body = new DOMParser().parseFromString(
    `<body>${html}</body>`,
    "text/html",
  ).body;
  return (
    <div className={styles.page}>
      {Array.from(body.childNodes).map((n, i) => toNodes(n, String(i)))}
    </div>
  );
}

const cleanTitle = (title: string): string =>
  title.replace(/^\/\//u, "").trim();

export function DocumentWindow({
  doc,
  onClose,
}: DocumentWindowProps): ReactElement {
  const [page, setPage] = useState(0);
  const pages = doc?.pages ?? [];
  const last = Math.max(0, pages.length - 1);
  const current = Math.min(page, last);
  const book = doc?.type === "book";
  return (
    <Window
      id="document"
      title={doc === null ? t("document.unknown") : cleanTitle(doc.title)}
      width={book ? 560 : 420}
      height={book ? 520 : 300}
      onClose={onClose}
      footer={
        <div className={styles.footer}>
          {pages.length > 1 && (
            <>
              <Button
                size="s"
                disabled={current === 0}
                onClick={() => setPage(current - 1)}
              >
                {t("document.prev")}
              </Button>
              <span>
                {t("document.page", { n: current + 1, total: pages.length })}
              </span>
              <Button
                size="s"
                disabled={current === last}
                onClick={() => setPage(current + 1)}
              >
                {t("document.next")}
              </Button>
            </>
          )}
          <Button variant="primary" onClick={onClose}>
            {t("document.close")}
          </Button>
        </div>
      }
    >
      <article className={styles.body} data-doc-type={doc?.type ?? "unknown"}>
        {doc !== null && doc.subtitle !== "" && (
          <p className={styles.subtitle}>{doc.subtitle}</p>
        )}
        {doc !== null && doc.author !== "" && (
          <p className={styles.author}>{doc.author}</p>
        )}
        {doc === null ? (
          <p>{t("document.missing")}</p>
        ) : pages.length === 0 ? (
          <p>{cleanTitle(doc.title)}</p>
        ) : (
          <DocumentPage html={pages[current] ?? ""} />
        )}
      </article>
    </Window>
  );
}
