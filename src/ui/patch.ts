/** What makes two pieces the same one: the kind of element and what it is for. */
const nameOf = (n: Node) => (n instanceof Element ? `${n.nodeName} ${n.getAttribute("data-a") ?? n.getAttribute("data-priority") ?? n.classList[0] ?? ""}` : n.nodeName);

/**
 * Brings an element up to new HTML and changes only what differs. Setting `innerHTML` makes new buttons, and a press that
 * began on an old one is lost: the browser only clicks what was there from press to release.
 */
export function patch(target: Element, html: string) {
  const next = document.createElement("template");
  next.innerHTML = html;
  children(target, next.content);
}

function children(target: Node, next: Node) {
  let old = target.firstChild;
  for (const piece of [...next.childNodes]) {
    const name = nameOf(piece);
    let same = old;
    while (same && nameOf(same) !== name) same = same.nextSibling;
    if (!same) {
      target.insertBefore(piece, old);
      continue;
    }
    while (old !== same) old = drop(old!);
    old = same.nextSibling;
    if (same instanceof Element) {
      attributes(same, piece as Element);
      children(same, piece);
    } else if (same.nodeValue !== piece.nodeValue) same.nodeValue = piece.nodeValue;
  }
  while (old) old = drop(old);
}

function drop(node: ChildNode) {
  const { nextSibling } = node;
  node.remove();
  return nextSibling;
}

function attributes(target: Element, next: Element) {
  for (const { name } of [...target.attributes]) if (!next.hasAttribute(name)) target.removeAttribute(name);
  for (const { name, value } of next.attributes) if (target.getAttribute(name) !== value) target.setAttribute(name, value);
}
