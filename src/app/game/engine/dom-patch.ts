/**
 * Small in-place DOM updates for the engine. Replacing markup wholesale
 * (innerHTML / outerHTML) throws away the elements under the pointer, which
 * drops their :hover state and restarts CSS animations: on a 100 ms
 * simulation tick that reads as flicker. These helpers keep every element
 * whose markup did not change and touch only what did.
 */

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Parses SVG markup (any number of top-level elements) into SVG-namespace elements. */
export function parseSvg(markup: string): Element[] {
  const t = document.createElement('template');
  t.innerHTML = markup.startsWith('<svg') ? markup : `<svg xmlns="${SVG_NS}">${markup}</svg>`;
  const root = t.content.firstElementChild;
  if (!root) return [];
  return markup.startsWith('<svg') ? [root] : [...root.children];
}

/** Whether two trees have the same node types, tags and child counts throughout. */
function sameShape(a: Node, b: Node): boolean {
  if (a.nodeType !== b.nodeType || a.nodeName !== b.nodeName) return false;
  const ac = a.childNodes,
    bc = b.childNodes;
  if (ac.length !== bc.length) return false;
  for (let i = 0; i < ac.length; i++) if (!sameShape(ac[i], bc[i])) return false;
  return true;
}

/** Copies attributes and text from `next` onto `cur`, which has the same shape. */
function copyOver(cur: Node, next: Node) {
  if (cur.nodeType !== Node.ELEMENT_NODE) {
    if (cur.nodeValue !== next.nodeValue) cur.nodeValue = next.nodeValue;
    return;
  }
  const c = cur as Element,
    n = next as Element;
  for (const { name } of [...c.attributes]) if (!n.hasAttribute(name)) c.removeAttribute(name);
  for (const { name, value } of [...n.attributes])
    if (c.getAttribute(name) !== value) c.setAttribute(name, value);
  for (let i = 0; i < c.childNodes.length; i++) copyOver(c.childNodes[i], n.childNodes[i]);
}

/** Updates `cur` to the given markup in place when possible; returns the element now in the DOM. */
export function morph(cur: Element, markup: string): Element {
  const [next] = parseSvg(markup);
  if (!next) return cur;
  if (sameShape(cur, next)) {
    copyOver(cur, next);
    return cur;
  }
  cur.replaceWith(next);
  return next;
}

/** Markup already in a keyed container, by key. */
export type KeyedCache = Map<string, { html: string; el: Element }>;

/**
 * Renders keyed SVG pieces into `parent` in the given order. A piece whose
 * key and markup match the last render keeps its element untouched; changed
 * pieces are rebuilt, vanished ones removed. Each piece's markup must be a
 * single top-level element.
 */
export function renderKeyed(
  parent: Element,
  cache: KeyedCache,
  pieces: [key: string, html: string][],
) {
  const live = new Set<string>();
  let at: ChildNode | null = parent.firstChild;
  for (const [key, html] of pieces) {
    live.add(key);
    let entry = cache.get(key);
    if (!entry || entry.html !== html) {
      const [el] = parseSvg(html);
      if (!el) continue;
      if (entry) {
        if (entry.el === at) at = at.nextSibling;
        entry.el.remove();
      }
      entry = { html, el };
      cache.set(key, entry);
    }
    if (entry.el !== at) parent.insertBefore(entry.el, at);
    else at = at.nextSibling;
  }
  for (const [key, { el }] of cache)
    if (!live.has(key)) {
      el.remove();
      cache.delete(key);
    }
}
