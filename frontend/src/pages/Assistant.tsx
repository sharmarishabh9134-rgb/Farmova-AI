import { Bot, Mic, MicOff, Pause, Play, Send, Sprout, Square, Trash2, Volume2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { api, errorText, useResource } from '../api'
import type { ChatMessage, Crop, Farm, Profile, Scan } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage, type Language } from '../i18n'

type SpeechLanguage = 'auto' | 'en' | 'hi' | 'kn' | 'te' | 'ta'
type SpeechState = 'idle' | 'recording' | 'transcribing' | 'speaking'
type Transcript = { text: string; language: string | null }

const speechLanguages: { code: SpeechLanguage; label: string }[] = [
  { code: 'auto', label: 'Detect automatically' }, { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिन्दी' }, { code: 'kn', label: 'ಕನ್ನಡ' },
  { code: 'te', label: 'తెలుగు' }, { code: 'ta', label: 'தமிழ்' },
]
const suggestions = ['Why are my tomato leaves turning yellow?', 'How can I prevent fungal diseases?', 'What should I do after detecting leaf blight?']
const speechTag: Record<string, string> = { en: 'en-IN', hi: 'hi-IN', kn: 'kn-IN', te: 'te-IN', ta: 'ta-IN' }

function startErrorMessage(error: unknown) {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Microphone permission was denied. Allow microphone access or type your question instead.'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No microphone was found. Connect a microphone or type your question instead.'
  if (name === 'NotReadableError') return 'The microphone is being used by another app. Close that app and try again.'
  return 'Microphone recording could not start. You can still type your question.'
}

function languageFromText(text: string) {
  const ranges: [string, number, number][] = [['kn', 0x0c80, 0x0cff], ['te', 0x0c00, 0x0c7f], ['ta', 0x0b80, 0x0bff], ['hi', 0x0900, 0x097f]]
  const match = ranges.map(([code, start, end]) => ({ code, count: [...text].filter(char => char.codePointAt(0)! >= start && char.codePointAt(0)! <= end).length })).sort((a, b) => b.count - a.count)[0]
  return match?.count ? match.code : 'en'
}

export default function Assistant() {
  const { language, setLanguage, t } = useLanguage()
  const messages = useResource<ChatMessage[]>('/voice-assistant/history?limit=100')
  const profile = useResource<Profile>('/farmers/me')
  const farms = useResource<Farm[]>('/farms')
  const crops = useResource<Crop[]>('/crops')
  const scans = useResource<Scan[]>('/detection/history?limit=10')
  const [question, setQuestion] = useState('')
  const [farmId, setFarmId] = useState('')
  const [cropId, setCropId] = useState('')
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>('auto')
  const [speechState, setSpeechState] = useState<SpeechState>('idle')
  const [recordingSupported, setRecordingSupported] = useState(false)
  const [transcriptLanguage, setTranscriptLanguage] = useState<string | null>(null)
  const [speakingId, setSpeakingId] = useState<number | null>(null)
  const [paused, setPaused] = useState(false)
  const [busy, setBusy] = useState(false)
  const [savingLanguage, setSavingLanguage] = useState(false)
  const [error, setError] = useState('')
  const [statusNote, setStatusNote] = useState('')
  const recorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const chunksRef = useRef<BlobPart[]>([])
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const audioUrlRef = useRef<string | null>(null)
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null)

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

  function releaseStream() {
    streamRef.current?.getTracks().forEach(track => track.stop())
    streamRef.current = null
    recorderRef.current = null
  }

  function stopSpeech() {
    audioRef.current?.pause()
    audioRef.current = null
    if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current)
    audioUrlRef.current = null
    window.speechSynthesis?.cancel()
    utteranceRef.current = null
    setSpeakingId(null)
    setPaused(false)
    if (speechState === 'speaking') setSpeechState('idle')
  }

  async function beginRecording() {
    setError(''); setStatusNote('')
    if (!recordingSupported) {
      setError('Voice recording is not supported in this browser. Type your question instead.')
      return
    }
    stopSpeech()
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
        releaseStream()
        if (!blob.size) { setSpeechState('idle'); setError('No speech was recorded. Try again.'); return }
        setSpeechState('transcribing')
        setStatusNote('Transcribing and identifying the spoken language…')
        const form = new FormData()
        form.append('file', blob, `recording.${blob.type.includes('mp4') ? 'm4a' : 'webm'}`)
        if (speechLanguage !== 'auto') form.append('language_hint', speechLanguage)
        try {
          const { data } = await api.post<Transcript>('/voice-assistant/speech-to-text', form, { timeout: 70_000 })
          setQuestion(data.text)
          setTranscriptLanguage(data.language)
          setStatusNote(data.language ? `Detected ${speechLanguages.find(item => item.code === data.language)?.label || data.language}. Review or edit the transcript before sending.` : 'Review or edit the transcript before sending.')
          setError('')
        } catch (reason) {
          setError(errorText(reason)); setStatusNote('')
        } finally { setSpeechState('idle') }
      }
      recorder.onerror = () => { releaseStream(); setSpeechState('idle'); setError('The recording could not be read. Try again or type your question.') }
      recorder.start()
      setSpeechState('recording')
    } catch (reason) {
      releaseStream(); setSpeechState('idle'); setError(startErrorMessage(reason))
    }
  }

  function toggleRecording() {
    const recorder = recorderRef.current
    if (recorder?.state === 'recording') {
      setSpeechState('transcribing')
      recorder.stop()
    } else void beginRecording()
  }

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question.trim() || busy) return
    stopSpeech(); setBusy(true); setError(''); setStatusNote('')
    try {
      await api.post('/voice-assistant/chat', {
        question: question.trim(), language_hint: transcriptLanguage, farm_id: farmId ? Number(farmId) : null, crop_id: cropId ? Number(cropId) : null,
      }, { timeout: 70_000 })
      setQuestion(''); setTranscriptLanguage(null); messages.refresh()
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy(false) }
  }

  async function clear() {
    if (!messages.data?.length || !window.confirm(t('Delete all saved assistant messages?'))) return
    setBusy(true); setError(''); stopSpeech()
    try { await api.delete('/voice-assistant/history'); messages.refresh() }
    catch (reason) { setError(errorText(reason)) }
    finally { setBusy(false) }
  }

  async function speak(item: ChatMessage) {
    if (!item.answer) return
    stopSpeech(); setError(''); setSpeechState('speaking'); setSpeakingId(item.id)
    const locale = speechTag[item.language || languageFromText(item.answer)] || 'en-IN'
    try {
      const { data } = await api.post<Blob>('/voice-assistant/text-to-speech', { text: item.answer, language: locale.split('-')[0] }, { responseType: 'blob', timeout: 70_000 })
      const url = URL.createObjectURL(data)
      audioUrlRef.current = url
      const audio = new Audio(url)
      audioRef.current = audio
      audio.onended = () => { stopSpeech(); setSpeechState('idle') }
      await audio.play()
    } catch {
      if (!window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') {
        setSpeechState('idle'); setSpeakingId(null); setError('Voice playback is unavailable on this device. The answer is available as text.')
        return
      }
      const utterance = new SpeechSynthesisUtterance(item.answer)
      utterance.lang = locale
      const voice = window.speechSynthesis.getVoices().find(candidate => candidate.lang.toLowerCase().startsWith(locale.slice(0, 2).toLowerCase()))
      if (voice) utterance.voice = voice
      utterance.onend = () => { utteranceRef.current = null; setSpeakingId(null); setSpeechState('idle'); setPaused(false) }
      utterance.onerror = () => { utteranceRef.current = null; setSpeakingId(null); setSpeechState('idle'); setPaused(false); setError('Voice playback could not start. The answer is available as text.') }
      utteranceRef.current = utterance
      setStatusNote('Using this device’s available voice.')
      window.speechSynthesis.speak(utterance)
    }
  }

  function pauseSpeech() {
    if (audioRef.current) {
      if (paused) void audioRef.current.play()
      else audioRef.current.pause()
    } else if (paused) window.speechSynthesis?.resume()
    else window.speechSynthesis?.pause()
    setPaused(!paused)
  }

  const visibleMessages = [...(messages.data || [])].reverse()
  const currentCrops = crops.data?.filter(crop => !farmId || crop.farm_id === Number(farmId)) || []
  const latestScan = scans.data?.find(scan => !farmId || scan.farm_id === Number(farmId))

  return <><PageTitle title="AI Voice Assistant" description="Speak naturally about crop problems and get careful farming guidance in your language."
    action={<button className="button button-outline" onClick={clear} disabled={busy || !messages.data?.length}><Trash2 size={17} /> {t('Clear chat')}</button>} />
    <section className="panel chat voice-chat">
      <div className="panel-head"><h2><span className="assistant-avatar"><Sprout size={20} /></span>{t('Farmova voice assistant')}</h2><label className="voice-select-label">{t('Preferred reply language')}<select aria-label={t('Preferred reply language')} value={language} disabled={savingLanguage || !profile.data} onChange={async event => {
        const value = event.target.value as Language
        setLanguage(value); setSavingLanguage(true); setError('')
        try { await api.patch('/farmers/me/language', { preferred_language: value }); profile.refresh() }
        catch (reason) { setError(errorText(reason)) }
        finally { setSavingLanguage(false) }
      }}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select></label></div>
      <p className="muted">{t('Ask in Kannada, Hindi, English, Telugu, Tamil, or another language. The assistant detects the spoken language and replies in kind.')}</p>
      <div className="assistant-context">
        <label>{t('Farm context')}<select value={farmId} disabled={busy || farms.loading} onChange={event => { setFarmId(event.target.value); setCropId('') }}><option value="">{t('No farm selected')}</option>{farms.data?.map(farm => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>
        <label>{t('Crop context')}<select value={cropId} disabled={busy || crops.loading || !currentCrops.length} onChange={event => setCropId(event.target.value)}><option value="">{t('No crop selected')}</option>{currentCrops.map(crop => <option key={crop.id} value={crop.id}>{crop.name}{crop.variety ? ` · ${crop.variety}` : ''}</option>)}</select></label>
        <p className="voice-context-note">{latestScan ? `${t('Latest screening context')}: ${latestScan.crop_name || t('Crop unspecified')} · ${latestScan.predicted_disease || t('Score unavailable')} · ${latestScan.confidence_percentage ?? t('Score unavailable')}%` : t('Your saved scan result will be included when available.')}</p>
      </div>
      {error && <Notice>{error}</Notice>}{messages.error && <Notice retry={messages.refresh}>{messages.error}</Notice>}
      <div className="chat-log voice-log" aria-live="polite" aria-busy={busy || speechState === 'transcribing'}>
        {messages.loading ? <Loading /> : visibleMessages.length ? visibleMessages.map(item => <div className="chat-pair" key={item.id}>
          <p className="bubble question">{item.question}</p>
          <div className="assistant-answer"><span className="assistant-avatar small"><Sprout size={16} /></span><div className="bubble answer">{item.answer || t('No AI answer was saved for this question.')}
            {item.answer && <div className="voice-actions"><button className="text-link" onClick={() => void speak(item)} disabled={busy}><Play size={15} /> {t('Play answer')}</button>
              {speakingId === item.id && <><button className="text-link" onClick={pauseSpeech}><Pause size={15} /> {t(paused ? 'Resume' : 'Pause')}</button><button className="text-link" onClick={() => { stopSpeech(); setSpeechState('idle') }}><Square size={14} /> {t('Stop')}</button></>}</div>}
          </div></div>
        </div>) : <Empty title="Start a conversation" description="Ask about crop symptoms, pests, soil, irrigation, or prevention." />}
        {busy && <Loading label="Farmova is preparing a careful answer…" />}
      </div>
      {speechState === 'recording' && <div className="listening-indicator" role="status"><span className="sound-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>{t('Listening — tap the microphone to finish')}</div>}
      {speechState === 'transcribing' && <Loading label="Transcribing and identifying the spoken language…" />}
      {speechState === 'speaking' && <div className="muted speech-status" role="status"><Volume2 size={16} />{t('Speaking answer…')}</div>}
      {statusNote && <p className="muted voice-status-note">{transcriptLanguage ? `${t('Detected language')}: ${speechLanguages.find(item => item.code === transcriptLanguage)?.label || transcriptLanguage}. ` : ''}{t(statusNote)}</p>}
      <div className="suggestions">{suggestions.map(text => <button type="button" className="tag" key={text} disabled={busy || speechState !== 'idle'} onClick={() => setQuestion(text)}>{t(text)}</button>)}</div>
      <form className="chat-compose voice-compose" onSubmit={send}>
        <label className="speech-language">{t('Spoken language')}<select value={speechLanguage} disabled={busy || speechState === 'recording' || speechState === 'transcribing'} onChange={event => setSpeechLanguage(event.target.value as SpeechLanguage)}>{speechLanguages.map(item => <option key={item.code} value={item.code}>{t(item.label)}</option>)}</select></label>
        <input aria-label={t('Message to Farmova')} placeholder={t('Type or transcribe your farming question')} maxLength={2000} value={question} disabled={busy || speechState === 'recording' || speechState === 'transcribing'} onChange={event => setQuestion(event.target.value)} />
        <button type="button" className={`button microphone-button ${speechState === 'recording' ? 'recording' : ''}`} disabled={busy || speechState === 'transcribing'} onClick={toggleRecording} aria-label={t(speechState === 'recording' ? 'Stop recording' : 'Start voice recording')} aria-pressed={speechState === 'recording'} title={recordingSupported ? t('Record your question') : t('Voice recording is unavailable')}>
          {speechState === 'recording' ? <MicOff size={19} /> : <Mic size={19} />}
        </button>
        <button className="button button-dark" disabled={busy || !question.trim() || speechState === 'recording' || speechState === 'transcribing'} aria-label={t('Send message')}><Send size={18} /></button>
      </form>
      {!recordingSupported && <p className="muted voice-status-note">{t('Voice recording is unavailable in this browser; you can still type your question.')}</p>}
    </section></>
}
