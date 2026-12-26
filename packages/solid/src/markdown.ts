/**
 * A small Markdown subset for info popovers: paragraphs, `-` lists, `code`,
 * **bold**, *italic* and [links](https://…). It builds DOM nodes directly and
 * never parses HTML, so diagram text cannot inject markup.
 */

const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_|\[([^\]]+)\]\(([^)\s]+)\)/g
const SAFE_URL = /^(https?:|mailto:)/i

function inline(text: string): Node[] {
  const nodes: Node[] = []
  let last = 0
  for (const match of text.matchAll(INLINE)) {
    if (match.index > last) nodes.push(document.createTextNode(text.slice(last, match.index)))
    last = match.index + match[0].length
    const [whole, code, bold, star, underscore, label, url] = match
    if (code !== undefined) nodes.push(element("code", [document.createTextNode(code)]))
    else if (bold !== undefined) nodes.push(element("strong", inline(bold)))
    else if (star !== undefined || underscore !== undefined) nodes.push(element("em", inline((star ?? underscore)!)))
    else if (label !== undefined && url !== undefined && SAFE_URL.test(url)) {
      const link = element("a", inline(label))
      link.href = url
      link.target = "_blank"
      link.rel = "noopener noreferrer"
      nodes.push(link)
    } else nodes.push(document.createTextNode(whole))
  }
  if (last < text.length) nodes.push(document.createTextNode(text.slice(last)))
  return nodes
}

function element<K extends keyof HTMLElementTagNameMap>(tag: K, children: Node[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  el.append(...children)
  return el
}

export function renderMarkdown(source: string): Node[] {
  const blocks: Node[] = []
  for (const block of source.split(/\n\s*\n/)) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean)
    if (!lines.length) continue
    const isItem = (line: string) => /^[-*]\s+/.test(line)
    let paragraph: string[] = []
    let items: string[] = []
    const flush = () => {
      if (paragraph.length) blocks.push(element("p", inline(paragraph.join(" "))))
      if (items.length) blocks.push(element("ul", items.map((item) => element("li", inline(item)))))
      paragraph = []
      items = []
    }
    for (const line of lines) {
      if (isItem(line)) {
        if (paragraph.length) flush()
        items.push(line.replace(/^[-*]\s+/, ""))
      } else if (items.length) {
        // A plain line after a list item continues that item.
        items[items.length - 1] += ` ${line}`
      } else paragraph.push(line)
    }
    flush()
  }
  return blocks
}
