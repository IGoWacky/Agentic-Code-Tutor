import type { FormEvent } from 'react'
import MarkdownContent from './MarkdownContent'

export type ChatMessage = { role: 'user' | 'assistant'; content: string; provider?: string }

type Props = {
  messages: ChatMessage[]
  followup: string
  busy: boolean
  onFollowupChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
}

function providerLabel(provider?: string) {
  if (provider === 'openai') return 'AI tutor · OpenAI'
  if (provider === 'ollama') return 'AI tutor · local Ollama'
  if (provider === 'fallback') return 'Fallback guidance'
  return 'AI tutor'
}

export default function ConversationThread({ messages, followup, busy, onFollowupChange, onSubmit }: Props) {
  return <>
    <div className="conversation-thread" aria-live="polite">
      {messages.map((message, index) => message.role === 'user'
        ? <article className="chat-message user-message" key={index}><span className="message-label">You</span><div className="user-bubble">{message.content}</div></article>
        : <article className="chat-message assistant-message" key={index}><span className="message-label">{providerLabel(message.provider)}</span><MarkdownContent content={message.content} /></article>)}
      {busy && <div className="thinking-message" role="status">The tutor is thinking…</div>}
    </div>
    <form className="followup-form" onSubmit={onSubmit}>
      <label htmlFor="followup-question">Ask a follow-up</label>
      <div className="followup-controls"><textarea id="followup-question" rows={2} maxLength={4000} value={followup} onChange={event => onFollowupChange(event.target.value)} placeholder="For example: What does this loop do?" /><button className="button button-primary" type="submit" disabled={busy || !followup.trim()}>{busy ? 'Sending…' : 'Send'}</button></div>
      <p>Your question and earlier messages are included so the tutor can follow along.</p>
    </form>
  </>
}
