import { Bot, Send, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, errorText, useResource } from '../api'
import type { ChatMessage, Profile } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage, type Language } from '../i18n'

const suggestions = ['Why are my tomato leaves turning yellow?', 'How can I prevent fungal diseases?', 'What should I do after detecting leaf blight?', 'How can I improve crop health?']

export default function Assistant() {
  const { language, setLanguage, t } = useLanguage()
  const messages = useResource<ChatMessage[]>('/chatbot/messages?limit=100')
  const profile = useResource<Profile>('/farmers/me')
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [error, setError] = useState('')
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim() || busy) return
    setBusy(true); setError('')
    try { await api.post('/chatbot/messages', { question: question.trim() }); setQuestion(''); messages.refresh() }
    catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function clear() {
    if (!messages.data?.length || !window.confirm(t('Delete all saved assistant messages?'))) return
    setBusy(true); setError('')
    try {
      let batch = messages.data
      while (batch.length) {
        for (const item of batch) await api.delete(`/chatbot/messages/${item.id}`)
        const response = await api.get<ChatMessage[]>('/chatbot/messages?limit=100')
        batch = response.data
      }
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false); messages.refresh() }
  }
  return <><PageTitle title="AI Farming Assistant" description="Look up curated disease guidance and revisit saved questions."
    action={<button className="button button-outline" onClick={clear} disabled={busy || !messages.data?.length}><Trash2 size={17} /> Clear chat</button>} />
    <section className="panel chat"><div className="panel-head"><h2><Bot size={21} /> {t('Farmova assistant')}</h2><select aria-label={t('Preferred language')} value={language} disabled={savingLanguage || !profile.data} onChange={async event => {
      const value = event.target.value as Language
      setLanguage(value); setSavingLanguage(true); setError(''); try { await api.patch('/farmers/me/language', { preferred_language: value }); profile.refresh() } catch (reason) { setError(errorText(reason)) } finally { setSavingLanguage(false) }
    }}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select></div>
    <p className="muted">{t('The current assistant looks up exact disease codes. Free-form advice and translated replies are unavailable.')}</p>
    {error && <Notice>{error}</Notice>}{messages.error && <Notice retry={messages.refresh}>{messages.error}</Notice>}
    <div className="chat-log" aria-live="polite">{messages.loading ? <Loading /> : messages.data?.length ? [...messages.data].reverse().map(item => <div className="chat-pair" key={item.id}><p className="bubble question">{item.question}</p><p className="bubble answer">{item.answer || t('No matching guidance was found in the catalog.')}</p></div>) : <Empty title="Start a conversation" description="Enter a disease code from the treatment catalog." />}{busy && <Loading label="Working on your request…" />}</div>
    <div className="suggestions">{suggestions.map(text => <button className="tag" key={text} disabled={busy} onClick={() => setQuestion(text)}>{text}</button>)}</div>
    <form className="chat-compose" onSubmit={send}><input aria-label={t('Message to Farmova')} placeholder={t('Enter a disease code or question')} maxLength={2000} value={question} disabled={busy} onChange={event => setQuestion(event.target.value)} /><button className="button button-dark" disabled={busy || !question.trim()} aria-label={t('Send message')}><Send size={18} /></button></form></section></>
}
