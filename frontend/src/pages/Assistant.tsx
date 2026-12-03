import { Mic, MicOff, Pause, Play, Send, Sprout, Square, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api, errorText } from '../api'
import { Empty, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

type SpeechLanguage = 'auto' | 'en' | 'hi' | 'kn' | 'te' | 'ta'
type AssistantState = 'idle' | 'listening' | 'transcribing' | 'thinking' | 'speaking' | 'error'
type Transcript = { text: string; language: string | null }
type ConversationMessage = { id: string; question: string; answer: string; language: string; created_at: string }

const historyKey = 'farmova.free.voice-history'
const speechLanguages: { code: SpeechLanguage; label: string }[] = [
  { code: 'auto', label: 'Detect automatically' }, { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' }, { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'te', label: 'తెలుగు' }, { code: 'ta', label: 'தமிழ்' },
]
const languageNames: Record<string, string> = { en: 'English', hi: 'Hindi', kn: 'Kannada', te: 'Telugu', ta: 'Tamil' }
const speechTag: Record<string, string> = { en: 'en-IN', hi: 'hi-IN', kn: 'kn-IN', te: 'te-IN', ta: 'ta-IN' }

function readHistory(): ConversationMessage[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(historyKey) || '[]')
    return Array.isArray(value) ? value as ConversationMessage[] : []
  } catch { return [] }
}

function languageFromText(text: string): string {
  const ranges: [string, number, number][] = [['kn', 0x0c80, 0x0cff], ['te', 0x0c00, 0x0c7f], ['ta', 0x0b80, 0x0bff], ['hi', 0x0900, 0x097f]]
  const match = ranges.map(([code, start, end]) => ({ code, count: [...text].filter(char => char.codePointAt(0)! >= start && char.codePointAt(0)! <= end).length })).sort((a, b) => b.count - a.count)[0]
  return match?.count ? match.code : 'en'
}

function microphoneError(error: unknown) {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Microphone permission was denied. Allow microphone access, or type your question instead.'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No microphone was found. Connect one, or type your question instead.'
  if (name === 'NotReadableError') return 'The microphone is being used by another app. Close that app and try again.'
  return 'Microphone recording could not start. You can still type your question.'
}

export default function Assistant() {
  const { t } = useLanguage()
  const [messages, setMessages] = useState<ConversationMessage[]>(readHistory)
  const [question, setQuestion] = useState('')
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>('auto')
  const [transcriptLanguage, setTranscriptLanguage] = useState<string | null>(null)
  const [assistantState, setAssistantState] = useState<AssistantState>('idle')
  const [recordingSupported, setRecordingSupported] = useState(false)
  const [speakingId, setSpeakingId] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)
  const [error, setError] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)
  const messagesRef = useRef(messages)
  const sendingRef = useRef(false)

  useEffect(() => {
    messagesRef.current = messages
    try { localStorage.setItem(historyKey, JSON.stringify(messages.slice(-60))) }
    catch { setStatusNote('This conversation could not be saved in this browser.') }
  }, [messages])

  useEffect(() => {
    const mediaDevices = Reflect.get(navigator, 'mediaDevices')
    const recorderConstructor = Reflect.get(window, 'MediaRecorder')
    setRecordingSupported(Boolean(mediaDevices && typeof Reflect.get(mediaDevices, 'getUserMedia') === 'function' && typeof recorderConstructor === 'function'))
    return () => {
      const recorder = recorderRef.current
      if (recorder?.state === 'recording') { recorder.onstop = null; recorder.stop() }
      streamRef.current?.getTracks().forEach(track => track.stop())
      audioRef.current?.pause()
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
      window.speechSynthesis?.cancel()
    }
  }, [])

  function releaseMicrophone() {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    recorderRef.current = null
  }

  function stopSpeaking() {
    audioRef.current?.pause()
    audioRef.current = null
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    audioUrlRef.current = null
    window.speechSynthesis?.cancel()
    utteranceRef.current = null
    setSpeakingId(null)
    setPaused(false)
    setAssistantState(current => current === 'speaking' ? 'idle' : current)
  }

  async function speak(answer: string, lang: string, id: string) {
    stopSpeaking()
    setAssistantState('speaking')
    setSpeakingId(id)
    const code = lang.split('-')[0].toLowerCase()
    const locale = speechTag[code] || 'en-IN'
    try {
      const { data } = await api.post<Blob>('/voice-assistant/text-to-speech', { text: answer, language: code }, { responseType: 'blob', timeout: 70_000 })
      const url = URL.createObjectURL(data)
      audioUrlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => { stopSpeaking(); setAssistantState('idle') }
      audio.onerror = () => { void speakOnDevice(answer, locale, id) }
      await audio.play()
    } catch {
      await speakOnDevice(answer, locale, id)
    }
  }

  async function speakOnDevice(answer: string, locale: string, id: string) {
    if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
      setAssistantState('idle'); setSpeakingId(null)
      setError('Voice playback is unavailable here. The written answer is still available.')
      return
    }
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    audioUrlRef.current = null
    audioRef.current = null
    const utterance = new SpeechSynthesisUtterance(answer)
    utterance.lang = locale
    const voice = window.speechSynthesis.getVoices().find(candidate => candidate.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()))
    if (voice) utterance.voice = voice
    utterance.onend = () => { utteranceRef.current = null; setSpeakingId(null); setAssistantState('idle'); setPaused(false) }
    utterance.onerror = () => { utteranceRef.current = null; setSpeakingId(null); setAssistantState('idle'); setPaused(false); setError('The device could not play speech. The written answer is still available.') }
    utteranceRef.current = utterance
    setSpeakingId(id)
    setStatusNote(voice ? `Speaking with this device’s ${languageNames[locale.slice(0, 2)] || 'available'} voice.` : `No matching ${languageNames[locale.slice(0, 2)] || 'language'} voice is installed. Trying the device’s default voice.`)
    window.speechSynthesis.speak(utterance)
  }

  async function ask(questionText: string, detectedLanguage?: string | null) {
    const prompt = questionText.trim()
    if (!prompt || sendingRef.current) return
    sendingRef.current = true
    stopSpeaking()
    setError(''); setStatusNote(''); setAssistantState('thinking')
    try {
      const context = messagesRef.current.slice(-6).flatMap(item => [
        { role: 'user' as const, content: item.question.slice(0, 1800) },
        { role: 'assistant' as const, content: item.answer.slice(0, 1800) },
      ]).slice(-12)
      const { data } = await api.post<{ question: string; answer: string; language: string | null }>('/voice-assistant/chat', {
        question: prompt,
        language_hint: detectedLanguage || (speechLanguage === 'auto' ? null : speechLanguage),
        conversation: context,
      }, { timeout: 70_000 })
      const language = data.language || detectedLanguage || languageFromText(prompt)
      const item: ConversationMessage = { id: crypto.randomUUID?.() || `${Date.now()}`, question: prompt, answer: data.answer, language, created_at: new Date().toISOString() }
      setMessages(previous => [...previous, item].slice(-60))
      setQuestion(''); setTranscriptLanguage(null)
      void speak(item.answer, item.language, item.id)
    } catch (reason) {
      setError(errorText(reason)); setAssistantState('error')
    } finally { sendingRef.current = false }
  }

  async function beginRecording() {
    setError(''); setStatusNote('')
    if (!recordingSupported) { setError('Voice recording is unavailable in this browser. Type your question instead.'); setAssistantState('error'); return }
    stopSpeaking()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const mimeType = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream)
      recorderRef.current = recorder
      chunksRef.current = []
      recorder.ondataavailable = event => { if (event.data.size) chunksRef.current.push(event.data) }
      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        releaseMicrophone()
        if (!blob.size) { setAssistantState('error'); setError('No speech was recorded. Try again or type your question.'); return }
        setAssistantState('transcribing'); setStatusNote('Converting your speech to text…')
        const form = new FormData()
        form.append('file', blob, `recording.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`)
        if (speechLanguage !== 'auto') form.append('language_hint', speechLanguage)
        try {
          const { data } = await api.post<Transcript>('/voice-assistant/speech-to-text', form, { timeout: 70_000 })
          setQuestion(data.text); setTranscriptLanguage(data.language)
          setStatusNote(`Recognized ${languageNames[data.language || ''] || 'speech'}. Sending your question to Farmova…`)
          await ask(data.text, data.language)
        } catch (reason) { setError(errorText(reason)); setAssistantState('error'); setStatusNote('') }
      }
      recorder.onerror = () => { releaseMicrophone(); setAssistantState('error'); setError('The recording could not be read. Try again or type your question.') }
      recorder.start()
      setAssistantState('listening')
    } catch (reason) { releaseMicrophone(); setAssistantState('error'); setError(microphoneError(reason)) }
  }

  function toggleRecording() {
    const recorder = recorderRef.current
    if (recorder?.state === 'recording') { setAssistantState('transcribing'); recorder.stop() }
    else void beginRecording()
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void ask(question, transcriptLanguage)
  }

  function togglePause() {
    if (audioRef.current) {
      if (paused) void audioRef.current.play()
      else audioRef.current.pause()
    } else if (paused) window.speechSynthesis?.resume()
    else window.speechSynthesis?.pause()
    setPaused(!paused)
  }

  function clearConversation() {
    if (!messages.length || !window.confirm('Clear this conversation from this browser?')) return
    stopSpeaking(); setMessages([]); setQuestion(''); setError(''); setStatusNote(''); setAssistantState('idle')
  }

  const isBusy = ['transcribing', 'thinking'].includes(assistantState)
  const stateLabel: Record<AssistantState, string> = {
    idle: 'Ready when you are', listening: 'Listening — tap the microphone to finish',
    transcribing: 'Transcribing your speech…', thinking: 'Farmova is preparing an answer…',
    speaking: 'Speaking the answer…', error: 'Action needed',
  }

  return <><PageTitle title="Farming Assistant" description="Speak or type a farming question. Farmova replies in your language." action={
    <button className="button button-outline" type="button" onClick={clearConversation} disabled={!messages.length || isBusy}><Square size={16} /> {t('Clear chat')}</button>
  } />
    <section className="panel chat voice-chat">
      <div className="panel-head"><h2><span className="assistant-avatar"><Sprout size={20} /></span>{t('Farmova voice assistant')}</h2>
        <label className="voice-select-label">{t('Spoken language')}<select aria-label={t('Spoken language')} value={speechLanguage} disabled={isBusy || assistantState === 'listening'} onChange={event => setSpeechLanguage(event.target.value as SpeechLanguage)}>{speechLanguages.map(item => <option value={item.code} key={item.code}>{t(item.label)}</option>)}</select></label>
      </div>
      <p className="voice-prompt">Tap the microphone and tell us your farming problem.</p>
      <div className={`voice-recording-area ${assistantState === 'listening' ? 'is-listening' : ''}`}>
        <button type="button" className={`microphone-button microphone-button-large ${assistantState === 'listening' ? 'recording' : ''}`} disabled={isBusy || assistantState === 'speaking'} onClick={toggleRecording} aria-label={t(assistantState === 'listening' ? 'Stop recording' : 'Start voice recording')} aria-pressed={assistantState === 'listening'}>
          {assistantState === 'listening' ? <MicOff size={32} /> : <Mic size={32} />}
        </button>
        {assistantState === 'listening' && <span className="sound-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}
        <p className={`assistant-state state-${assistantState}`} role="status">{t(stateLabel[assistantState])}</p>
        {assistantState === 'listening' && <p className="muted">Your microphone is actively recording.</p>}
        {!recordingSupported && <p className="muted">Voice recording isn’t available in this browser. You can still type below.</p>}
      </div>
      {statusNote && <p className="muted voice-status-note" role="status">{statusNote}</p>}
      {error && <Notice>{error}</Notice>}
      <div className="chat-log voice-log" aria-live="polite" aria-busy={isBusy}>
        {messages.length ? messages.map(item => <div className="chat-pair" key={item.id}>
          <p className="bubble question">{item.question}</p>
          <div className="assistant-answer"><span className="assistant-avatar small"><Sprout size={16} /></span><div className="bubble answer"><p>{item.answer}</p><small className="muted">{languageNames[item.language] || item.language} · {new Date(item.created_at).toLocaleString()}</small>
            <div className="voice-actions"><button className="text-link" onClick={() => void speak(item.answer, item.language, item.id)} disabled={isBusy}><Play size={15} /> {t('Play answer')}</button>
              {speakingId === item.id && <><button className="text-link" onClick={togglePause}><Pause size={15} /> {t(paused ? 'Resume' : 'Pause')}</button><button className="text-link" onClick={stopSpeaking}><Square size={14} /> {t('Stop')}</button></>}</div>
          </div></div>
        </div>) : <Empty title="Start a conversation" description="Ask about crop symptoms, pests, soil, irrigation, or prevention." />}
      </div>
      <form className="chat-compose voice-compose" onSubmit={submit}>
        <input aria-label={t('Message to Farmova')} placeholder={t('Type or transcribe your farming question')} maxLength={2000} value={question} disabled={isBusy || assistantState === 'listening'} onChange={event => setQuestion(event.target.value)} />
        <button className="button button-dark" disabled={isBusy || !question.trim() || assistantState === 'listening'} aria-label={t('Send message')}><Send size={18} /></button>
      </form>
      <p className="muted voice-status-note">AI conversation is enabled when the backend has its AI_API_KEY configured. This conversation is saved in this browser only.</p>
    </section>
  </>
}
