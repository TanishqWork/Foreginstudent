const blockElements = new Set([
  'article', 'blockquote', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'p', 'pre', 'section',
])
const skippedElements = new Set(['script', 'style', 'template', 'title'])

export function addParagraphSpacing(text: string): string {
  return text.replace(/(\S[^\S\r\n]*)\r?\n(?=[^\S\r\n]*\S)/gu, '$1\n\n')
}

export function formattedStatementPaste(html: string, plainText: string): string | null {
  if (!html) return null

  // Template content stays inert. Only text is inserted into the statement editor.
  const template = document.createElement('template')
  template.innerHTML = html
  const parts: string[] = []

  function appendText(node: Node) {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push((node.nodeValue ?? '').replace(/[\t\r\n\f ]+/gu, ' '))
    }
    if (!(node instanceof Element) || skippedElements.has(node.localName) || node.hasAttribute('hidden')) return
    if (node.localName === 'br') {
      parts.push('\n')
      return
    }
    const isBlock = blockElements.has(node.localName)
    if (isBlock) parts.push('\n\n')
    node.childNodes.forEach(appendText)
    if (isBlock) parts.push('\n\n')
  }

  template.content.childNodes.forEach(appendText)
  const paragraphs = parts.join('').split(/\n[\t ]*\n/u).map((part) => part.trim()).filter(Boolean)
  if (!paragraphs.length) return null
  if (!plainText) return paragraphs.join('\n\n')
  if (paragraphs.length === 1) return null

  // Use the formatted clipboard data only for break positions. If the two
  // representations differ in wording, let the browser paste the plain text.
  const sourceWords = [...plainText.matchAll(/\S+/gu)]
  const paragraphWords = paragraphs.map((paragraph) => paragraph.match(/\S+/gu) ?? [])
  const formattedWords = paragraphWords.flat()
  if (formattedWords.length !== sourceWords.length || formattedWords.some((word, index) => word !== sourceWords[index][0])) return null

  const spacedParagraphs: string[] = []
  let nextWord = 0
  let start = 0
  for (const words of paragraphWords.slice(0, -1)) {
    nextWord += words.length
    const lastWord = sourceWords[nextWord - 1]
    spacedParagraphs.push(plainText.slice(start, lastWord.index + lastWord[0].length))
    start = sourceWords[nextWord].index
  }
  spacedParagraphs.push(plainText.slice(start))
  return spacedParagraphs.join('\n\n')
}
