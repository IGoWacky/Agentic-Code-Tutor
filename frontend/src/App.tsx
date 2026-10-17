import { useEffect, useState } from 'react'
import CodeEditor from './CodeEditor'
import ConversationThread, { type ChatMessage } from './ConversationThread'

type Page = 'Home' | 'Code Tutor' | 'Debug My Code' | 'Visualize Code' | 'Idea to Code'
type TraceEvent = { index: number; line: number; event: string; description: string; variables: Record<string, string>; stack: string[] }
type RunResult = { stdout: string; stderr: string; return_code: number; duration_ms: number; timed_out: boolean; trace: TraceEvent[] }
type TutorAnswer = { content: string; provider: string; setup_message?: string | null }
type ChatRequest = { kind: 'explanation' | 'debugging' | 'translation'; prompt?: string }

const examples = [
  { title: 'Add numbers in a list', tag: 'Lists and loops', page: 'Code Tutor' as Page, code: 'numbers = [2, 4, 6]\ntotal = 0\n\nfor number in numbers:\n    total += number\n\nprint(f"Sum: {total}")', description: 'See how a loop visits each number and keeps a running total.' },
  { title: 'Say hello with a function', tag: 'Functions', page: 'Code Tutor' as Page, code: 'def greet(name):\n    message = f"Hello, {name}!"\n    return message\n\nresult = greet("Ada")\nprint(result)', description: 'Follow a value into a function and back again.' },
  { title: 'Spot a tiny bug', tag: 'Debugging', page: 'Debug My Code' as Page, code: 'numbers = [3, 6, 9]\ntotal = 0\n\nfor number in numbers:\n    total =+ number\n\nprint(total)', description: 'Compare the result with the running total you expected.' },
]
const navItems: { page: Page; icon: string; hint: string }[] = [
  { page: 'Home', icon: '⌂', hint: 'Your learning home' },
  { page: 'Code Tutor', icon: '✳', hint: 'Understand a Python program' },
  { page: 'Debug My Code', icon: '⌕', hint: 'Find out why code behaves unexpectedly' },
  { page: 'Visualize Code', icon: '▤', hint: 'Watch Python run one step at a time' },
  { page: 'Idea to Code', icon: '↗', hint: 'Turn a plain-language idea into Python' },
]
const starter = examples[0].code
const pageCopy: Record<Exclude<Page, 'Home'>, { eyebrow: string; title: string; description: string }> = {
  'Code Tutor': { eyebrow: 'LEARN WITH A TUTOR', title: 'Understand your code', description: 'Bring a Python example or your own code. We’ll walk through what it does in everyday language.' },
  'Debug My Code': { eyebrow: 'DEBUG TOGETHER', title: 'Let’s figure out what happened', description: 'Run your program, share what you expected, and ask the tutor to help explain the difference.' },
  'Visualize Code': { eyebrow: 'STEP BY STEP', title: 'See your code in motion', description: 'Run a real execution trace and follow the active line, variables, and function calls.' },
  'Idea to Code': { eyebrow: 'START WITH AN IDEA', title: 'Turn your idea into Python', description: 'Describe what you want your program to do. The tutor can suggest steps and a Python starting point.' },
}

function App() {
  const [page, setPage] = useState<Page>('Home')
  const [code, setCode] = useState(starter)
  const [prompt, setPrompt] = useState('')
  const [expected, setExpected] = useState('')
  const [result, setResult] = useState<RunResult | null>(null)
  const [answer, setAnswer] = useState<TutorAnswer | null>(null)
  const [conversation, setConversation] = useState<ChatMessage[]>([])
  const [chatRequest, setChatRequest] = useState<ChatRequest | null>(null)
  const [followup, setFollowup] = useState('')
  const [outputTab, setOutputTab] = useState<'output' | 'tutor'>('output')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [step, setStep] = useState(0)
  const [playing, setPlaying] = useState(false)
  const active = result?.trace[step]
  const baseUrl = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000'

  useEffect(() => {
    if (!playing || !result?.trace.length) return
    const timer = window.setInterval(() => setStep(current => {
      if (current >= result.trace.length - 1) { setPlaying(false); return current }
      return current + 1
    }), 850)
    return () => window.clearInterval(timer)
  }, [playing, result?.trace.length])

  async function post<T,>(path: string, body: object): Promise<T> {
    const response = await fetch(`${baseUrl}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    if (!response.ok) {
      const detail = await response.json().catch(() => null) as { detail?: string } | null
      throw new Error(detail?.detail || `The request failed (${response.status}).`)
    }
    return response.json() as Promise<T>
  }

  async function execute(withTrace: boolean) {
    setBusy(true); setNotice(''); setAnswer(null); setOutputTab('output')
    try {
      const data = await post<RunResult>(withTrace ? '/api/trace' : '/api/run', { code })
      setResult(data); setStep(0); setPlaying(false)
      if (data.stderr) setNotice(data.stderr)
    } catch (cause) {
      setNotice(`${cause instanceof Error ? cause.message : 'The request failed.'} Check that the learning service is running.`)
    } finally { setBusy(false) }
  }

  async function ask(kind: 'explanation' | 'debugging' | 'translation') {
    setBusy(true); setNotice(''); setAnswer(null); setConversation([]); setChatRequest(null)
    const initialQuestion = kind === 'translation' ? prompt : kind === 'debugging' ? 'Help me understand and debug this code.' : 'Please explain this code step by step.'
    try {
      const data = await post<TutorAnswer>(kind === 'translation' ? '/api/translate' : '/api/assistant',
        kind === 'translation' ? { prompt, messages: [] } : { code, error: kind === 'debugging' ? (expected ? `Expected behavior: ${expected}` : '') : '', expected, messages: [] })
      setAnswer(data)
      setConversation([{ role: 'user', content: initialQuestion }, { role: 'assistant', content: data.content, provider: data.provider }])
      setChatRequest({ kind, ...(kind === 'translation' ? { prompt } : {}) })
      setOutputTab('tutor')
      if (data.setup_message) setNotice(data.setup_message)
      else if (data.provider === 'fallback') setNotice('The configured AI model is unavailable. This is a fallback response, not a model-generated answer.')
    } catch (cause) {
      setNotice(`${cause instanceof Error ? cause.message : 'The request failed.'} Check that the learning service is running.`)
    } finally { setBusy(false) }
  }

  async function sendFollowup(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const question = followup.trim()
    if (!question || !chatRequest || busy) return
    const userMessage: ChatMessage = { role: 'user', content: question }
    const requestMessages = [...conversation.slice(-11), userMessage].map(({ role, content }) => ({ role, content }))
    setBusy(true); setNotice('')
    try {
      const body = chatRequest.kind === 'translation'
        ? { prompt: chatRequest.prompt || '', messages: requestMessages }
        : { code, error: chatRequest.kind === 'debugging' ? (expected ? `Expected behavior: ${expected}` : '') : '', expected, messages: requestMessages }
      const data = await post<TutorAnswer>(chatRequest.kind === 'translation' ? '/api/translate' : '/api/assistant', body)
      setConversation(current => [...current, userMessage, { role: 'assistant', content: data.content, provider: data.provider }])
      setAnswer(data); setFollowup(''); setOutputTab('tutor')
      if (data.setup_message) setNotice(data.setup_message)
      else if (data.provider === 'fallback') setNotice('The configured AI model is unavailable. This is a fallback response, not a model-generated answer.')
    } catch (cause) {
      setNotice(`${cause instanceof Error ? cause.message : 'The request failed.'} Check that the learning service is running.`)
    } finally { setBusy(false) }
  }

  function clearConversation() {
    setConversation([]); setChatRequest(null); setAnswer(null); setFollowup(''); setNotice('')
  }

  function changeCode(next: string) {
    setCode(next)
    if (next !== code) { clearConversation(); setOutputTab('output') }
  }

  function goTo(next: Page) {
    if (next !== page) { clearConversation(); setOutputTab('output') }
    setPage(next); setNotice(''); setPlaying(false)
  }

  function loadExample(example: typeof examples[number]) {
    setCode(example.code); setResult(null); clearConversation(); setPage(example.page); setOutputTab('output'); setStep(0)
  }

  const generatedCode = answer?.content.match(/```(?:python)?\s*\n([\s\S]*?)```/i)?.[1]?.trim() || ''
  const pageInfo = page === 'Home' ? null : pageCopy[page]

  return <div className="app-shell">
    <header className="topbar">
      <button className="brand" onClick={() => goTo('Home')} aria-label="Codewise home"><span className="brand-mark">{`</>`}</span><span>codewise</span><span className="brand-caption">PYTHON LEARNING</span></button>
      <div className="topbar-note"><span className="topbar-spark">✳</span> A friendly place to learn Python</div>
      <button className="top-home" onClick={() => goTo('Home')}>Home <span aria-hidden="true">⌂</span></button>
    </header>
    <div className="page-layout">
      <aside className="sidebar" aria-label="Main navigation">
        <p className="nav-label">YOUR LEARNING SPACE</p>
        <nav className="nav-items">{navItems.map(item => <button key={item.page} className={`nav-item ${page === item.page ? 'selected' : ''}`} aria-current={page === item.page ? 'page' : undefined} title={item.hint} onClick={() => goTo(item.page)}><span className="nav-icon" aria-hidden="true">{item.icon}</span><span>{item.page}</span></button>)}</nav>
        <div className="sidebar-tip"><span className="tip-icon" aria-hidden="true">✦</span><strong>Small steps count</strong><p>Try something, see what happens, and stay curious.</p></div>
        <p className="sidebar-foot">Python · Learn by doing</p>
      </aside>
      <main className="main-area">
        {page === 'Home' ? <>
          <section className="welcome-card">
            <div className="welcome-copy"><p className="eyebrow">WELCOME TO YOUR LEARNING SPACE</p><h1>Let’s learn to code.</h1><p>Explore Python one small step at a time. Ask questions, try an idea, or see exactly how your code runs.</p><button className="button button-primary" onClick={() => goTo('Code Tutor')}>Open the Code Tutor <span aria-hidden="true">→</span></button></div>
            <div className="welcome-art" aria-hidden="true"><div className="art-sun"/><div className="art-card"><span>python</span><code><i>for</i> idea <i>in</i> curious_minds:<br />&nbsp;&nbsp;learn(idea)</code><b>One line at a time</b></div><span className="art-spark spark-one">✦</span><span className="art-spark spark-two">✳</span></div>
          </section>
          <section className="home-section"><div className="section-heading"><div><p className="eyebrow">CHOOSE A PLACE TO START</p><h2>What would you like to do?</h2></div></div>
            <div className="feature-grid">{[
              { page: 'Code Tutor' as Page, icon: '✳', tone: 'lilac', title: 'Understand my code', description: 'Get a clear, step-by-step explanation of a Python program.' },
              { page: 'Debug My Code' as Page, icon: '⌕', tone: 'peach', title: 'Fix an error', description: 'Find out why your code behaves differently than you expected.' },
              { page: 'Visualize Code' as Page, icon: '▤', tone: 'mint', title: 'Visualize my code', description: 'Follow each line and watch your variables change as it runs.' },
              { page: 'Idea to Code' as Page, icon: '↗', tone: 'blue', title: 'Turn my idea into code', description: 'Start with plain English and shape it into Python.' },
            ].map(card => <button className="feature-card" key={card.page} onClick={() => goTo(card.page)}><span className={`feature-icon ${card.tone}`} aria-hidden="true">{card.icon}</span><span className="feature-title">{card.title}</span><span className="feature-description">{card.description}</span><span className="feature-link">Get started <span aria-hidden="true">→</span></span></button>)}</div>
          </section>
          <section className="home-section practice-section"><div className="section-heading"><div><p className="eyebrow">A FEW FRIENDLY EXAMPLES</p><h2>Try a little Python</h2></div><p className="section-aside">Choose one to load it into a learning activity.</p></div>
            <div className="practice-grid">{examples.map(example => <button className="practice-card" key={example.title} onClick={() => loadExample(example)}><span className="practice-tag">{example.tag}</span><strong>{example.title}</strong><span>{example.description}</span><span className="practice-link">Try this example <span aria-hidden="true">→</span></span></button>)}</div>
          </section>
          <aside className="learning-tip"><span className="tip-bulb" aria-hidden="true">✦</span><div><strong>A learning tip</strong><p>Changing one small thing in a program is a great way to discover what each line does.</p></div><button onClick={() => loadExample(examples[0])}>Explore an example <span aria-hidden="true">→</span></button></aside>
        </> : <>
          <div className="breadcrumb"><button onClick={() => goTo('Home')}>Home</button><span aria-hidden="true">/</span><span>{page}</span></div>
          <section className="page-heading"><div><p className="eyebrow">{pageInfo?.eyebrow}</p><h1>{pageInfo?.title}</h1><p>{pageInfo?.description}</p></div><button className="button button-quiet" onClick={() => { setCode(starter); setResult(null); clearConversation(); setPrompt(''); setExpected(''); setNotice(''); setStep(0) }}>Reset activity</button></section>
          {page === 'Idea to Code' && <section className="idea-panel"><label htmlFor="idea-prompt">WHAT WOULD YOU LIKE YOUR PROGRAM TO DO?</label><textarea id="idea-prompt" className="idea-input" rows={3} placeholder="For example: add all the numbers in a list and show me the total." value={prompt} onChange={event => setPrompt(event.target.value)} /><div className="prompt-examples"><span>Try an idea:</span>{['Find the biggest number in a list', 'Count how many words are in a sentence', 'Say hello using someone’s name'].map(text => <button key={text} onClick={() => setPrompt(text)}>{text}</button>)}</div><button className="button button-primary" onClick={() => ask('translation')} disabled={busy || !prompt.trim()}>{busy ? 'Thinking through your idea…' : 'Show me the steps and code'} <span aria-hidden="true">→</span></button></section>}
          {page === 'Debug My Code' && <section className="debug-prompt"><div><label htmlFor="expected">WHAT DID YOU EXPECT TO HAPPEN?</label><p>A short description helps the tutor understand the problem.</p></div><input id="expected" value={expected} onChange={event => setExpected(event.target.value)} placeholder="I expected the total to be 18…" /></section>}
          {page === 'Code Tutor' && <div className="sample-row"><span>Start with an example:</span>{examples.slice(0, 2).map(example => <button key={example.title} onClick={() => loadExample(example)}>{example.title}</button>)}</div>}
          <div className="workspace-grid">
            <section className="editor-card" aria-label="Python workspace"><div className="panel-toolbar"><div className="file-label"><span className="python-badge">Py</span><strong>Your Python code</strong></div><button className="toolbar-reset" onClick={() => { setCode(starter); setResult(null); clearConversation(); setNotice(''); setStep(0) }}>Reset code</button></div>
              <CodeEditor code={code} onChange={changeCode} activeLine={page === 'Visualize Code' ? active?.line : undefined} />
              <div className="editor-footer"><span className="language-label"><span className="language-dot"/> Python · beginner friendly</span><div className="editor-actions">{page !== 'Idea to Code' && <button className="button button-secondary" onClick={() => ask(page === 'Debug My Code' ? 'debugging' : 'explanation')} disabled={busy || !code.trim()}>{busy ? 'Working…' : page === 'Debug My Code' ? 'Ask the tutor' : 'Explain my code'}</button>}<button className="button button-primary run-button" onClick={() => execute(page === 'Visualize Code')} disabled={busy || !code.trim()}><span aria-hidden="true">▶</span> {busy ? 'Running…' : page === 'Visualize Code' ? 'Run and visualize' : 'Run my code'}</button></div></div>
            </section>
            <section className="learning-panel" aria-label="Learning results"><div className="result-tabs"><button className={outputTab === 'output' ? 'active' : ''} onClick={() => setOutputTab('output')}>Run results</button><button className={outputTab === 'tutor' ? 'active' : ''} onClick={() => setOutputTab('tutor')}>Tutor response</button></div>
              <div className="result-content">{outputTab === 'tutor' && conversation.length > 0 ? <div className="tutor-response"><div className="response-heading"><span className="response-icon" aria-hidden="true">✳</span><div><h2>{page === 'Idea to Code' ? 'Your idea, in steps' : page === 'Debug My Code' ? 'Let’s understand the problem' : 'Let’s understand this code'}</h2><p>Response from {answer?.provider === 'openai' ? 'OpenAI' : answer?.provider === 'ollama' ? 'your local Ollama model' : 'the configured fallback'}</p></div></div><div className="thread-toolbar"><span>Continue where you left off</span><button onClick={clearConversation}>Start a new conversation</button></div><ConversationThread messages={conversation} followup={followup} busy={busy} onFollowupChange={setFollowup} onSubmit={sendFollowup} />{page === 'Idea to Code' && generatedCode && <div className="generated-actions"><button className="button button-secondary" onClick={async () => { try { await navigator.clipboard.writeText(generatedCode); setNotice('Generated code copied.') } catch { setNotice('Clipboard access is unavailable in this browser.') } }}>Copy Python code</button><button className="button button-primary" onClick={() => { setCode(generatedCode); clearConversation(); setPage('Code Tutor'); setOutputTab('output'); setResult(null); setNotice('Generated code is ready in the Code Tutor.') }}>Use in Code Tutor <span aria-hidden="true">→</span></button></div>}</div>
                : outputTab === 'tutor' ? <div className="empty-state"><span className="empty-illustration" aria-hidden="true">✳</span><h2>{page === 'Idea to Code' ? 'Your steps will appear here' : 'Your tutor is ready when you are'}</h2><p>{page === 'Idea to Code' ? 'Describe a small program idea above, then ask for steps and Python.' : 'Choose Explain my code or Ask the tutor to get a plain-language explanation.'}</p></div>
                : result ? <div className="run-result"><div className="run-summary"><span className={`run-status ${result.return_code === 0 ? 'status-good' : 'status-error'}`}>{result.return_code === 0 ? 'Finished running' : result.timed_out ? 'Time limit reached' : 'There was an error'}</span><span>{result.duration_ms} ms</span></div>{result.stdout && <><h3 className="result-label">WHAT YOUR PROGRAM PRINTED</h3><pre className="console-output">{result.stdout}</pre></>}{result.stderr && <><h3 className="result-label error-label">ERROR OR TRACE NOTE</h3><pre className="console-error">{result.stderr}</pre></>}{!result.stdout && !result.stderr && <p className="no-output">Your program finished without printing anything.</p>}
                  {page === 'Visualize Code' && (result.trace.length ? <div className="trace-panel"><div className="trace-title"><div><p className="eyebrow">FOLLOW THE PROGRAM</p><h2>Step through the code</h2></div><span className="step-count">Step {step + 1} <span>of {result.trace.length}</span></span></div><input className="step-slider" aria-label="Execution step" type="range" min="0" max={result.trace.length - 1} value={step} onChange={event => { setPlaying(false); setStep(Number(event.target.value)) }} /><div className="trace-actions"><button onClick={() => { setPlaying(false); setStep(Math.max(0, step - 1)) }} disabled={step === 0}>← Previous step</button><button onClick={() => setPlaying(!playing)} disabled={!playing && step === result.trace.length - 1}>{playing ? 'Ⅱ Pause' : '▶ Play'}</button><button onClick={() => { setPlaying(false); setStep(0) }}>Restart</button><button onClick={() => { setPlaying(false); setStep(Math.min(result.trace.length - 1, step + 1)) }} disabled={step === result.trace.length - 1}>Next step →</button></div>{active && <><div className="current-step"><span className="step-line">Line {active.line}</span><p>{active.event === 'call' ? `Python started the ${active.stack.at(-1) || 'current'} function.` : active.event === 'return' ? 'This function is returning its result.' : active.event === 'exception' ? 'Python reached an error on this line.' : `Python is now running line ${active.line}.`}</p></div><section className="variable-inspector"><h3>Values at this step</h3>{Object.entries(active.variables).length ? Object.entries(active.variables).map(([name, value]) => <div className="variable-card" key={name}><code className="variable-name">{name}</code>{value.startsWith('[') && value.endsWith(']') ? <div className="list-values" aria-label={`${name} list values`}>{value.slice(1, -1).split(/,\s*/).filter(Boolean).map((item, index) => <code key={`${index}-${item}`}><small>{index}</small>{item}</code>)}</div> : <code className="variable-value">{value}</code>}</div>) : <p className="muted-copy">No variable values were recorded for this step.</p>}</section><details className="technical-details"><summary>More detail: function calls</summary><div className="call-stack">{active.stack.length ? active.stack.map((name, index) => <code key={`${name}-${index}`}>{name}()</code>) : <p>No function is currently active.</p>}</div></details></>}</div> : <div className="trace-empty"><strong>This program ran, but no steps were recorded.</strong><p>Try a short Python example, then choose Run and visualize again.</p></div>)}
                </div> : <div className="empty-state"><span className="empty-illustration" aria-hidden="true">{page === 'Visualize Code' ? '▤' : '⌁'}</span><h2>{page === 'Visualize Code' ? 'Ready to take a closer look?' : 'Your result will appear here'}</h2><p>{page === 'Visualize Code' ? 'Run your code to follow its real execution, one line at a time.' : 'Run your code to see what it prints. You can change the example and try again.'}</p>{page !== 'Visualize Code' && <button className="text-action" onClick={() => setOutputTab('tutor')}>See how the tutor can help →</button>}</div>}</div>
              {notice && <div className="notice" role="status"><span aria-hidden="true">ⓘ</span>{notice}</div>}
            </section>
          </div>
          {page !== 'Idea to Code' && <p className="workspace-hint"><span aria-hidden="true">✦</span> {page === 'Visualize Code' ? 'The highlighted line and recorded values come from your program’s actual execution.' : page === 'Debug My Code' ? 'Run the code to see its actual output, then ask the tutor to help explain what happened.' : 'There’s no wrong place to start. Try changing a value and see what happens.'}</p>}
        </>}
        <footer className="page-footer"><span>Curiosity is a good place to start.</span><span>CODEWISE <i>·</i> LEARN PYTHON BY DOING</span></footer>
      </main>
    </div>
  </div>
}

export default App
