import { useState } from 'react'
import type { FormEvent } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import { dateLabel, diseaseName } from '../api'
import type { Scan } from '../api'
import { ActionLink, Empty, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

type LocalFarm = { id: string; name: string; location: string; crops: string }
type LocalScan = { id: string; result: Scan }
const farmKey = 'farmova.guest.farms'
const scanKey = 'farmova.guest.scans'

function read<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value as T[] : []
  } catch { return [] }
}

export function saveGuestScan(result: Scan) {
  localStorage.setItem(scanKey, JSON.stringify([{ id: crypto.randomUUID(), result }, ...read<LocalScan>(scanKey)].slice(0, 100)))
}

export function GuestFarms() {
  const { t } = useLanguage()
  const [farms, setFarms] = useState(() => read<LocalFarm>(farmKey))
  const [error, setError] = useState('')
  function update(records: LocalFarm[]) {
    try { localStorage.setItem(farmKey, JSON.stringify(records)); setFarms(records); setError(''); return true }
    catch { setError(t('Farm records could not be saved on this device.')); return false }
  }
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const name = String(data.get('name') ?? '').trim()
    if (!name) return
    if (update([...farms, { id: crypto.randomUUID(), name, location: String(data.get('location') ?? '').trim(), crops: String(data.get('crops') ?? '').trim() }])) form.reset()
  }
  return <><PageTitle title="My Farms" description="Keep farm names, locations and crops in this browser." />
    {error && <Notice>{error}</Notice>}
    <form className="panel edit-form" onSubmit={add}><h2>{t('Add a farm')}</h2>
      <label>{t('Farm name')}<input name="name" required maxLength={100} /></label>
      <label>{t('Location')}<input name="location" maxLength={120} /></label>
      <label>{t('Crops')}<input name="crops" maxLength={180} /></label>
      <button className="button button-dark">{t('Save farm')}</button>
    </form>
    <section className="panel"><header className="panel-head"><h2>{t('Saved farms')}</h2></header>
      {farms.length ? <ul className="record-list">{farms.map(farm => <li key={farm.id}><span><strong>{farm.name}</strong><small>{[farm.location, farm.crops].filter(Boolean).join(' · ')}</small></span><button className="button button-outline" onClick={() => update(farms.filter(item => item.id !== farm.id))}>Remove</button></li>)}</ul> :
        <Empty title="No farms saved on this device" />}
    </section></>
}

const topics = [
  { question: 'How do I take a clear scan?', answer: 'Photograph one leaf in even daylight. Fill the frame, focus on the affected area, and include the crop name.' },
  { question: 'What should I do after an uncertain result?', answer: 'Retake the photo from a different angle. If symptoms are spreading, note when they began and ask a local agricultural extension service to identify the cause.' },
  { question: 'How do I scout after wet weather?', answer: 'Check a few plants across the field and record where symptoms appear. Compare affected and unaffected plants and avoid handling wet foliage.' },
]

export function GuestAssistant() {
  const [answers, setAnswers] = useState<number[]>([])
  const { t } = useLanguage()
  return <><PageTitle title="Farming Assistant" description="Get started with guided questions about scanning and field scouting." />
    <section className="panel"><header className="panel-head"><h2>{t('Choose a question')}</h2></header>
      <div className="suggestions">{topics.map((topic, index) => <button className="tag" key={topic.question} onClick={() => setAnswers(previous => [...previous, index].slice(-12))}>{t(topic.question)}</button>)}</div>
      <div className="chat-log" aria-live="polite">{answers.length ? answers.map((index, position) => <div className="chat-pair" key={position}><p className="bubble question">{t(topics[index].question)}</p><p className="bubble answer">{t(topics[index].answer)}</p></div>) :
        <Empty title="Pick a question to get guidance" />}</div>
      <p className="muted">Guest mode offers prepared guidance.</p>
    </section></>
}

export function GuestHistory() {
  const { t } = useLanguage()
  const { scanId } = useParams()
  const [records, setRecords] = useState(() => read<LocalScan>(scanKey))
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const visible = records.filter(({ id, result }) => scanId ? id === scanId : `${result.crop_name ?? ''} ${diseaseName(result.predicted_disease)}`.toLowerCase().includes(query.trim().toLowerCase()))
  return <><PageTitle title={scanId ? 'Scan details' : 'Scan History'} description="Review scans completed in this browser." action={<ActionLink to={scanId ? '/app/history' : '/app/scanner'}>{t(scanId ? 'All scans' : 'Open scanner')}</ActionLink>} />
    <section className="panel">{error && <Notice>{error}</Notice>}
      {!scanId && <label>{t('Search by crop or result')}<input value={query} onChange={event => setQuery(event.target.value)} /></label>}
      {visible.length ? <ul className="record-list">{visible.map(({ id, result }) => <li key={id}>
        <span><strong>{result.uncertain ? t('Uncertain') : diseaseName(result.predicted_disease)}</strong><small>{result.crop_name || t('Crop unspecified')} · {dateLabel(result.timestamp)} · {result.confidence_percentage == null ? t('Score unavailable') : `${result.confidence_percentage}% ${t('model score')}`}</small>{scanId && <p>{result.explanation}</p>}</span>
        {scanId ? <button className="button button-outline" onClick={() => {
          const remaining = records.filter(entry => entry.id !== id)
          try { localStorage.setItem(scanKey, JSON.stringify(remaining)); setRecords(remaining) } catch { setError('Could not remove this scan.') }
        }}>{t('Remove local scan')}</button> : <ActionLink to={`/app/history/${id}`}>{t('Details')}</ActionLink>}
      </li>)}</ul> : <Empty title={scanId ? 'This scan is unavailable on this device' : records.length ? 'No scans match your search' : 'No guest scans saved yet'} />}
    </section></>
}

export function GuestTreatment() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const code = params.get('code')
  return <><PageTitle title="Disease Treatment" description="Use the screening result to prepare for a confirmed diagnosis." />
    <section className="panel"><header className="panel-head"><h2>{code ? diseaseName(code) : t('Before treating a crop')}</h2></header>
      <ol><li>{t('Record the crop, affected area, and when symptoms first appeared.')}</li><li>{t('Photograph both sides of a leaf and compare symptoms across several plants.')}</li><li>{t('Ask your local agricultural extension service to confirm the cause before choosing a treatment.')}</li></ol>
      <p className="muted">{t('No treatment catalog is connected in guest mode.')}</p><ActionLink to="/app/scanner">{t('Screen a leaf')}</ActionLink>
    </section></>
}
