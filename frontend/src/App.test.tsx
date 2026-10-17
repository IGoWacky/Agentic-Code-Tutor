import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import App from './App'

afterEach(() => vi.unstubAllGlobals())

describe('learning workspace', () => {
  it('welcomes beginners and offers the four learning activities', () => {
    render(<App />)

    expect(screen.getByRole('heading', { name: 'Let’s learn to code.' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Understand my code/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Fix an error/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Visualize my code/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Turn my idea into code/ })).toBeInTheDocument()
  })

  it('opens the tutor with the real editor and starter examples', () => {
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Understand my code/ }))

    expect(screen.getByRole('heading', { name: 'Understand your code' })).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: 'Python code editor' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Say hello with a function/ }))
    expect((screen.getByRole('textbox', { name: 'Python code editor' }) as HTMLTextAreaElement).value).toContain('def greet')
  })

  it('runs actual trace data and shows the step controls', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ stdout: '5\n', stderr: '', return_code: 0, duration_ms: 4, timed_out: false, trace: [
        { index: 0, line: 1, event: 'line', description: 'line', variables: { value: '5' }, stack: ['<module>'] },
      ] }),
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Visualize my code/ }))
    fireEvent.click(screen.getByRole('button', { name: /Run and visualize/ }))

    await waitFor(() => expect(screen.getByText('Step 1')).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/trace'), expect.objectContaining({ method: 'POST' }))
    expect(screen.getByText('Python is now running line 1.')).toBeInTheDocument()
  })

  it('renders tutor replies as Markdown and sends follow-up context', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ content: '# What this code does\n\nIt **adds** `number` values.\n\n1. First step\n2. Second step\n\n```python\nprint(total)\n```', provider: 'ollama' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ content: 'The loop repeats once for each item in the list.', provider: 'ollama' }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Understand my code/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Explain my code' }))

    expect(await screen.findByRole('heading', { name: 'What this code does' })).toBeInTheDocument()
    expect(screen.getByText('adds')).toBeInTheDocument()
    expect(screen.getByText('First step')).toBeInTheDocument()
    expect(screen.getByText('print(total)')).toBeInTheDocument()

    fireEvent.change(screen.getByRole('textbox', { name: 'Ask a follow-up' }), { target: { value: 'Why does the loop repeat?' } })
    fireEvent.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('The loop repeats once for each item in the list.')).toBeInTheDocument()
    const followupBody = JSON.parse(fetchMock.mock.calls[1][1].body)
    expect(followupBody.messages).toEqual([
      { role: 'user', content: 'Please explain this code step by step.' },
      { role: 'assistant', content: '# What this code does\n\nIt **adds** `number` values.\n\n1. First step\n2. Second step\n\n```python\nprint(total)\n```' },
      { role: 'user', content: 'Why does the loop repeat?' },
    ])
  })

  it('opens idea prompts and sends the existing translation request', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ content: '1. Add the numbers.', provider: 'ollama' }) })
    vi.stubGlobal('fetch', fetchMock)
    render(<App />)
    fireEvent.click(screen.getByRole('button', { name: /Turn my idea into code/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Find the biggest number in a list' }))
    fireEvent.click(screen.getByRole('button', { name: /Show me the steps and code/ }))

    await waitFor(() => expect(screen.getByText('Add the numbers.')).toBeInTheDocument())
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('/api/translate'), expect.objectContaining({ method: 'POST' }))
  })
})
