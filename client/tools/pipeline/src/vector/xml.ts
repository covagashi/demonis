/**
 * Árbol XML mínimo para los SVG de arakne (sprint 07). Conserva el texto de
 * atributos y de nodos de texto tal cual (sin decodificar entidades) para que
 * `serializeXml(parseXml(x))` sea fiel; solo entiende lo que emite arakne:
 * elementos con atributos entre comillas, comentarios, prólogo `<?xml ?>` y texto.
 */
export interface XmlElement {
  tag: string;
  attrs: [string, string][];
  children: XmlNode[];
}
export type XmlNode = XmlElement | string;

export interface XmlDoc {
  /** todo lo anterior al elemento raíz (prólogo, comentarios) */
  prolog: string;
  root: XmlElement;
}

function isSpace(c: number): boolean {
  return c === 32 || c === 10 || c === 13 || c === 9;
}

function isNameEnd(c: number): boolean {
  return isSpace(c) || c === 47 /* / */ || c === 62 /* > */ || c === 61; /* = */
}

export function parseXml(src: string): XmlDoc {
  let i = 0;
  const n = src.length;
  let prologEnd = -1;
  const stack: XmlElement[] = [];
  let root: XmlElement | undefined;

  const skipUntil = (token: string): void => {
    const j = src.indexOf(token, i);
    if (j < 0) throw new Error(`XML sin cerrar (${token})`);
    i = j + token.length;
  };

  while (i < n) {
    if (src.charCodeAt(i) !== 60 /* < */) {
      const j = src.indexOf("<", i);
      const end = j < 0 ? n : j;
      const text = src.slice(i, end);
      const top = stack[stack.length - 1];
      if (top && text.length > 0) top.children.push(text);
      i = end;
      continue;
    }
    if (src.startsWith("<?", i)) {
      skipUntil("?>");
      continue;
    }
    if (src.startsWith("<!--", i)) {
      skipUntil("-->");
      continue;
    }
    if (src.startsWith("<![CDATA[", i)) {
      const start = i;
      skipUntil("]]>");
      const top = stack[stack.length - 1];
      if (top) top.children.push(src.slice(start, i));
      continue;
    }
    if (src.startsWith("<!", i)) {
      skipUntil(">");
      continue;
    }
    if (src.charCodeAt(i + 1) === 47 /* / */) {
      const j = src.indexOf(">", i);
      if (j < 0) throw new Error("XML sin cerrar (>)");
      const name = src.slice(i + 2, j).trim();
      const open = stack.pop();
      if (!open || open.tag !== name) {
        throw new Error(`etiqueta de cierre inesperada: ${name}`);
      }
      i = j + 1;
      continue;
    }
    // etiqueta de apertura
    if (root === undefined && prologEnd < 0) prologEnd = i;
    let j = i + 1;
    while (j < n && !isNameEnd(src.charCodeAt(j))) j++;
    const el: XmlElement = {
      tag: src.slice(i + 1, j),
      attrs: [],
      children: [],
    };
    let selfClose = false;
    for (;;) {
      while (j < n && isSpace(src.charCodeAt(j))) j++;
      const c = src.charCodeAt(j);
      if (c === 62 /* > */) {
        j++;
        break;
      }
      if (c === 47 /* / */) {
        selfClose = true;
        j = src.indexOf(">", j) + 1;
        break;
      }
      let k = j;
      while (k < n && src[k] !== "=" && !isSpace(src.charCodeAt(k))) k++;
      const name = src.slice(j, k);
      while (k < n && src[k] !== "=") k++;
      k++;
      while (k < n && isSpace(src.charCodeAt(k))) k++;
      const q = src[k];
      if (q !== '"' && q !== "'") {
        throw new Error(`atributo sin comillas: ${name}`);
      }
      const e = src.indexOf(q, k + 1);
      if (e < 0) throw new Error(`atributo sin cerrar: ${name}`);
      el.attrs.push([name, src.slice(k + 1, e)]);
      j = e + 1;
    }
    const top = stack[stack.length - 1];
    if (top) top.children.push(el);
    else if (root === undefined) root = el;
    else throw new Error("más de un elemento raíz");
    if (!selfClose) stack.push(el);
    i = j;
  }
  if (!root) throw new Error("XML sin elemento raíz");
  if (stack.length > 0) throw new Error("XML con etiquetas sin cerrar");
  return { prolog: src.slice(0, prologEnd < 0 ? 0 : prologEnd), root };
}

export function serializeXml(doc: XmlDoc): string {
  const out: string[] = [doc.prolog];
  const emit = (el: XmlElement): void => {
    out.push("<", el.tag);
    for (const [k, v] of el.attrs) out.push(" ", k, '="', v, '"');
    if (el.children.length === 0) {
      out.push("/>");
      return;
    }
    out.push(">");
    for (const c of el.children) {
      if (typeof c === "string") out.push(c);
      else emit(c);
    }
    out.push("</", el.tag, ">");
  };
  emit(doc.root);
  return out.join("");
}

export function getAttr(el: XmlElement, name: string): string | undefined {
  for (const a of el.attrs) if (a[0] === name) return a[1];
  return undefined;
}

export function setAttr(el: XmlElement, name: string, value: string): void {
  for (const a of el.attrs) {
    if (a[0] === name) {
      a[1] = value;
      return;
    }
  }
  el.attrs.push([name, value]);
}

export function removeAttr(el: XmlElement, name: string): void {
  el.attrs = el.attrs.filter((a) => a[0] !== name);
}

export function cloneElement(el: XmlElement): XmlElement {
  return {
    tag: el.tag,
    attrs: el.attrs.map((a): [string, string] => [a[0], a[1]]),
    children: el.children.map((c) =>
      typeof c === "string" ? c : cloneElement(c),
    ),
  };
}

/** Hijos que son elementos. */
export function elementChildren(el: XmlElement): XmlElement[] {
  return el.children.filter((c): c is XmlElement => typeof c !== "string");
}

/** Recorrido en profundidad por todos los elementos del subárbol (incluida la raíz). */
export function* descendants(el: XmlElement): Generator<XmlElement> {
  yield el;
  for (const c of el.children) {
    if (typeof c !== "string") yield* descendants(c);
  }
}
