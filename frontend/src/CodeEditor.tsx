import { useRef } from 'react'

type Props = {
  code: string
  onChange: (code: string) => void
  activeLine?: number
}

const tokenPattern = /(#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(\b(?:and|as|assert|async|await|break|class|continue|def|del|elif|else|except|False|finally|for|from|global|if|import|in|is|lambda|None|nonlocal|not|or|pass|raise|return|True|try|while|with|yield)\b)|(\b\d+(?:\.\d+)?\b)|(\b[A-Za-z_]\w*(?=\s*\())|([+\-*/%=<>!]+)|([A-Za-z_]\w*)/g

function highlighted(line: string) {
  const parts = []
  let cursor = 0
  tokenPattern.lastIndex = 0
  for (const match of line.matchAll(tokenPattern)) {
    const index = match.index ?? 0
    if (index > cursor) parts.push(<span key={`plain-${cursor}`}>{line.slice(cursor, index)}</span>)
    const className = match[1] ? (match[1].startsWith('#') ? 'token-comment' : 'token-string') : match[2] ? 'token-keyword' : match[3] ? 'token-number' : match[4] ? 'token-function' : match[5] ? 'token-operator' : 'token-name'
    parts.push(<span className={className} key={`token-${index}`}>{match[0]}</span>)
    cursor = index + match[0].length
  }
  if (cursor < line.length) parts.push(<span key={`plain-${cursor}`}>{line.slice(cursor)}</span>)
  return parts.length ? parts : ' '
}

export default function CodeEditor({ code, onChange, activeLine }: Props) {
  const backdrop = useRef<HTMLPreElement>(null)
  const lines = code.split('\n')
  return (
    <div className="editor-body">
      <div className="line-numbers" aria-hidden="true">
        {lines.map((_, index) => <span className={activeLine === index + 1 ? 'line-active' : ''} key={index}>{index + 1}</span>)}
      </div>
      <div className="code-surface">
        <pre className="code-highlight" aria-hidden="true" ref={backdrop}>{lines.map((line, index) => <span className={`source-line ${activeLine === index + 1 ? 'source-line-active' : ''}`} key={index}>{highlighted(line)}{'\n'}</span>)}</pre>
        <textarea
          className="code-input"
          aria-label="Python code editor"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          value={code}
          onChange={event => onChange(event.target.value)}
          onScroll={event => {
            if (backdrop.current) {
              backdrop.current.scrollTop = event.currentTarget.scrollTop
              backdrop.current.scrollLeft = event.currentTarget.scrollLeft
            }
          }}
          onKeyDown={event => {
            if (event.key !== 'Tab') return
            event.preventDefault()
            const target = event.currentTarget
            const start = target.selectionStart
            const end = target.selectionEnd
            onChange(`${code.slice(0, start)}    ${code.slice(end)}`)
            requestAnimationFrame(() => target.setSelectionRange(start + 4, start + 4))
          }}
        />
      </div>
    </div>
  )
}
