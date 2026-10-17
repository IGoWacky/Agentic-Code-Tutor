import { Fragment } from 'react'

function InlineMarkdown({ text }: { text: string }) {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\(https?:\/\/[^\s)]+\))/g
  return <>{text.split(pattern).map((part, index) => {
    if ((part.startsWith('**') && part.endsWith('**')) || (part.startsWith('__') && part.endsWith('__'))) return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code className="inline-code" key={index}>{part.slice(1, -1)}</code>
    if ((part.startsWith('*') && part.endsWith('*')) || (part.startsWith('_') && part.endsWith('_'))) return <em key={index}>{part.slice(1, -1)}</em>
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
    if (link) return <a href={link[2]} key={index} target="_blank" rel="noreferrer">{link[1]}</a>
    return <Fragment key={index}>{part}</Fragment>
  })}</>
}

function isBlockStart(line: string) {
  return /^\s*(#{1,6}\s|```|[-*+]\s|\d+[.)]\s|>\s?|(?:-{3,}|\*{3,}|_{3,})\s*$)/.test(line)
}

export default function MarkdownContent({ content }: { content: string }) {
  const lines = content.replace(/\r\n?/g, '\n').split('\n')
  const blocks = []
  let index = 0
  while (index < lines.length) {
    const line = lines[index]
    if (!line.trim()) { index++; continue }

    const fence = line.match(/^\s*```\s*([\w+-]*)\s*$/)
    if (fence) {
      const codeLines = []
      index++
      while (index < lines.length && !/^\s*```\s*$/.test(lines[index])) codeLines.push(lines[index++])
      if (index < lines.length) index++
      blocks.push(<pre className="markdown-code" key={`code-${index}`}><code>{codeLines.join('\n')}</code></pre>)
      continue
    }

    const heading = line.match(/^\s*(#{1,6})\s+(.+?)\s*#*\s*$/)
    if (heading) {
      const Tag = `h${Math.min(heading[1].length, 4)}` as 'h1' | 'h2' | 'h3' | 'h4'
      blocks.push(<Tag key={`heading-${index}`}><InlineMarkdown text={heading[2]} /></Tag>); index++; continue
    }

    const unordered = line.match(/^\s*[-*+]\s+(.+)/)
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)/)
    if (unordered || ordered) {
      const isOrdered = Boolean(ordered)
      const items = []
      while (index < lines.length) {
        const item = lines[index].match(isOrdered ? /^\s*\d+[.)]\s+(.+)/ : /^\s*[-*+]\s+(.+)/)
        if (!item) break
        items.push(<li key={index}><InlineMarkdown text={item[1]} /></li>); index++
      }
      blocks.push(isOrdered ? <ol key={`list-${index}`}>{items}</ol> : <ul key={`list-${index}`}>{items}</ul>)
      continue
    }

    if (/^\s*>/.test(line)) {
      const quote = []
      while (index < lines.length && /^\s*>/.test(lines[index])) quote.push(lines[index++].replace(/^\s*>\s?/, ''))
      blocks.push(<blockquote key={`quote-${index}`}><InlineMarkdown text={quote.join(' ')} /></blockquote>); continue
    }
    if (/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { blocks.push(<hr key={`rule-${index}`} />); index++; continue }

    const paragraph = [line]
    index++
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index])) paragraph.push(lines[index++])
    blocks.push(<p key={`paragraph-${index}`}><InlineMarkdown text={paragraph.join(' ')} /></p>)
  }
  return <div className="markdown-content">{blocks}</div>
}
