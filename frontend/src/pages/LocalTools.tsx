import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { dateLabel, diseaseName } from '../api'
import type { Scan } from '../api'
import { ActionLink, Empty, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

type Farm = { id: string; name: string; location: string; crops: string }
type SavedScan = { id: string; result: Scan }
const farmKey = 'farmova.free.farms'
const scanKey = 'farmova.free.scans'

function read<T>(key: string): T[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    return Array.isArray(value) ? value as T[] : []
  } catch { return [] }
}

export function saveLocalScan(result: Scan) {
  const id = crypto.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
  localStorage.setItem(scanKey, JSON.stringify([{ id, result }, ...read<SavedScan>(scanKey)].slice(0, 100)))
}

function LocalFarms() {
  const { t } = useLanguage()
  const [farms, setFarms] = useState(() => read<Farm>(farmKey))
  const [error, setError] = useState('')
  function save(records: Farm[]) {
    try { localStorage.setItem(farmKey, JSON.stringify(records)); setFarms(records); setError('') }
    catch { setError('Farm details could not be saved in this browser.') }
  }
  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const name = String(data.get('name') || '').trim()
    if (!name) return
    save([...farms, { id: crypto.randomUUID?.() || String(Date.now()), name, location: String(data.get('location') || '').trim(), crops: String(data.get('crops') || '').trim() }])
    event.currentTarget.reset()
  }
  return <><PageTitle title="My Farms" description="Save farm names, locations and crops in this browser." />
    {error && <Notice>{error}</Notice>}
    <form className="panel edit-form" onSubmit={add}><h2>{t('Add a farm')}</h2>
      <label>{t('Farm name')}<input name="name" required maxLength={100} /></label>
      <label>{t('Location')}<input name="location" maxLength={120} /></label>
      <label>{t('Crops')}<input name="crops" maxLength={180} /></label>
      <button className="button button-dark"><Plus size={17} /> {t('Save farm')}</button>
    </form>
    <section className="panel"><header className="panel-head"><h2>{t('Saved farms')}</h2></header>
      {farms.length ? <ul className="record-list">{farms.map(farm => <li key={farm.id}><span><strong>{farm.name}</strong><small>{[farm.location, farm.crops].filter(Boolean).join(' · ')}</small></span><button className="button button-outline" onClick={() => save(farms.filter(item => item.id !== farm.id))}><Trash2 size={15} /> {t('Remove')}</button></li>)}</ul> : <Empty title="No farms saved yet" />}
      <p className="muted">These details stay in this browser and are not synced to an account.</p>
    </section>
  </>
}

function LocalHistory() {
  const { t } = useLanguage()
  const { scanId } = useParams()
  const [records, setRecords] = useState(() => read<SavedScan>(scanKey))
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const visible = records.filter(({ id, result }) => scanId ? id === scanId : `${result.crop_name || ''} ${diseaseName(result.predicted_disease)}`.toLowerCase().includes(query.trim().toLowerCase()))
  function remove(id: string) {
    const remaining = records.filter(item => item.id !== id)
    try { localStorage.setItem(scanKey, JSON.stringify(remaining)); setRecords(remaining); setError('') }
    catch { setError('This scan could not be removed from this browser.') }
  }
  return <><PageTitle title={scanId ? 'Scan details' : 'Scan history'} description="Review screenings saved in this browser." action={<ActionLink to={scanId ? '/app/history' : '/app/scanner'}>{t(scanId ? 'All scans' : 'New scan')}</ActionLink>} />
    <section className="panel">{error && <Notice>{error}</Notice>}
      {!scanId && <label className="search-field"><input aria-label={t('Search scans')} placeholder={t('Search crop or disease')} value={query} onChange={event => setQuery(event.target.value)} /></label>}
      {visible.length ? <ul className="record-list">{visible.map(({ id, result }) => <li key={id}><span><strong>{result.uncertain ? t('Uncertain') : diseaseName(result.predicted_disease)}</strong><small>{result.crop_name || t('Crop unspecified')} · {dateLabel(result.timestamp)} · {result.confidence_percentage == null ? t('Score unavailable') : `${result.confidence_percentage}% ${t('model score')}`}</small>{scanId && <p>{result.explanation}</p>}</span>{scanId ? <button className="button button-outline" onClick={() => remove(id)}><Trash2 size={15} /> {t('Remove local scan')}</button> : <Link className="text-link" to={`/app/history/${id}`}>{t('Details')}</Link>}</li>)}</ul> : <Empty title={records.length ? 'No matching scans' : 'No scans saved in this browser yet'} />}
      <p className="muted">Scans stay on this device. Clearing browser storage removes them.</p>
    </section>
  </>
}

export default function LocalTools({ mode }: { mode: 'farms' | 'history' }) {
  if (mode === 'farms') return <LocalFarms />
  return <LocalHistory />
}
