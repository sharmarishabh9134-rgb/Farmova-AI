import { Send, Sprout, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api, errorText } from '../api'
import { Empty, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

type ConversationMessage = { id: number; question: string; answer: string | null; created_at: string }

export default function Assistant() {
  const { t } = useLanguage()
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const sendingRef = useRef(false)
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    let active = true
    api.get<ConversationMessage[]>('/chatbot/messages')
      .then(({ data }) => { if (active) setMessages([...data].reverse()) })
      .catch(reason => { if (active) setError(errorText(reason)) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, sending])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const prompt = question.trim()
    if (!prompt || sendingRef.current) return
    sendingRef.current = true
    setSending(true)
    setError('')
    try {
      const { data } = await api.post<ConversationMessage>('/chatbot/messages', { question: prompt }, { timeout: 70_000 })
      setMessages(previous => [...previous, data])
      setQuestion('')
    } catch (reason) {
      setError(errorText(reason))
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  async function clearConversation() {
    if (!messages.length || !window.confirm('Clear this conversation?')) return
    setError('')
    try {
      await api.delete('/chatbot/messages')
      setMessages([])
    } catch (reason) {
      setError(errorText(reason))
    }
  }

  return <>
    <PageTitle title="Farming Assistant" description="Ask a farming question. Farmova replies in your language." action={
      <button className="button button-outline" type="button" onClick={() => void clearConversation()} disabled={!messages.length || loading || sending}>
        <Trash2 size={16} /> {t('Clear chat')}
      </button>
    } />
    <section className="panel chat farmer-chat">
      <div className="panel-head"><h2><span className="assistant-avatar"><Sprout size={20} /></span>{t('Farmova Farmer AI')}</h2></div>
      {error && <Notice>{error}</Notice>}
      <div className="chat-log farmer-chat-log" aria-live="polite" aria-busy={loading || sending}>
        {messages.length ? messages.map(item => <div className="chat-pair" key={item.id}>
          <p className="bubble question">{item.question}</p>
          <div className="assistant-answer">
            <span className="assistant-avatar small"><Sprout size={16} /></span>
            <div className="bubble answer">
              <p>{item.answer || 'No answer is available for this message.'}</p>
              <small className="muted">{new Date(item.created_at).toLocaleString()}</small>
            </div>
          </div>
        </div>) : loading ? <p className="muted">Loading your conversation…</p> : <Empty title="Start a conversation" description="Ask about crop symptoms, pests, soil, irrigation, or prevention." />}
        {sending && <p className="muted" role="status">Farmova is preparing an answer…</p>}
        <div ref={bottomRef} />
      </div>
      <form className="chat-compose farmer-chat-compose" onSubmit={submit}>
        <input aria-label={t('Message to Farmova')} placeholder={t('Ask a farming question')} maxLength={2000} value={question} disabled={loading || sending} onChange={event => setQuestion(event.target.value)} />
        <button className="button button-dark" disabled={loading || sending || !question.trim()} aria-label={t('Send message')}><Send size={18} /></button>
      </form>
      <p className="muted farmer-chat-note">AI replies require the backend AI_API_KEY. Your signed-in conversation is saved to your account.</p>
    </section>
  </>
}
