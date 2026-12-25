/**
 * Lets Google Translate and React share a page. Translate takes a text node out and puts a <font> with the translation
 * in its place. React still holds the old node, so its next removal throws and the whole page goes blank, and a changed
 * number is written where nobody sees it. This remembers which <font> stands for which text and acts on that one.
 */
const stand = new WeakMap<Node, Element>()

/** The node that stands on the page for one that React holds. */
const onPage = (node: Node, parent: Node): Node | null => {
  if (node.parentNode === parent) return node
  const font = stand.get(node)
  return font?.parentNode === parent ? font : null
}
const isFont = (node: Node | null | undefined): node is Element => node?.nodeName === 'FONT'

if (typeof window !== 'undefined' && typeof MutationObserver === 'function') {
  const { removeChild, insertBefore } = Node.prototype
  Node.prototype.removeChild = function <T extends Node>(this: Node, child: T): T {
    const node = onPage(child, this)
    // Gone already: there is nothing left to take away.
    if (!node && stand.has(child)) return child
    removeChild.call(this, node ?? child)
    return child
  }
  Node.prototype.insertBefore = function <T extends Node>(this: Node, added: T, before: Node | null): T {
    const place = before && (onPage(before, this) ?? (stand.has(before) ? null : before))
    return insertBefore.call(this, added, place) as T
  }

  // New words in a text that was taken out: show them again, and Translate picks them up from there.
  const words = new MutationObserver((records) => {
    for (const { target } of records) {
      const font = stand.get(target)
      if (!font?.parentNode || target.parentNode) continue
      stand.delete(target)
      font.replaceWith(target)
    }
  })
  new MutationObserver((records) => {
    for (const { addedNodes, removedNodes, previousSibling, nextSibling } of records) {
      for (const node of removedNodes) {
        if (node.nodeType !== Node.TEXT_NODE || node.parentNode) continue
        const font = [...addedNodes, previousSibling, nextSibling].find(isFont)
        if (!font) continue
        stand.set(node, font)
        words.observe(node, { characterData: true })
      }
    }
  }).observe(document.documentElement, { childList: true, subtree: true })
}
