import { BookOpen, Search } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { diseaseName, useResource } from '../api'
import type { Disease, Treatment } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

export default function Treatments() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const code = params.get('code')
  const catalog = useResource<Disease[]>('/diseases')
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState<number>()
  const disease = catalog.data?.find(item => item.id === selected) || catalog.data?.find(item => item.code.toLowerCase() === code?.toLowerCase())
  const entries = useResource<Treatment[]>(disease ? `/treatments?disease_id=${disease.id}` : null)
  const visible = catalog.data?.filter(item => (item.name + item.code).toLowerCase().includes(query.trim().toLowerCase()))
  return <><PageTitle title="Disease Treatment" description="Browse the curated disease catalog and its published treatment guidance." />
    <div className="dashboard-grid"><section className="panel"><header className="panel-head"><h2>{t('Disease catalog')}</h2><BookOpen size={20} /></header><label className="search-field"><Search size={18} /><input aria-label={t('Search disease catalog')} placeholder={t('Search diseases')} value={query} onChange={event => setQuery(event.target.value)} /></label>
      {catalog.loading ? <Loading /> : catalog.error ? <Notice retry={catalog.refresh}>{catalog.error}</Notice> : visible?.length ? <div className="choice-list">{visible.map(item => <button key={item.id} aria-pressed={disease?.id === item.id} onClick={() => setSelected(item.id)}>{item.name}</button>)}</div> : <Empty title={t(catalog.data?.length ? 'No matching diseases' : 'The catalog is empty')} />}
    </section><section className="panel"><header className="panel-head"><h2>{disease?.name || t('Treatment guidance')}</h2></header>
      {disease ? <><h3>{t('Disease notes')}</h3><p className="preserve-lines">{disease.description}</p><h3>{t('Published treatment entries')}</h3>{entries.loading ? <Loading /> : entries.error ? <Notice retry={entries.refresh}>{entries.error}</Notice> : entries.data?.length ? entries.data.map(entry => <article className="treatment-entry" key={entry.id}><h4>{entry.title}</h4><p className="preserve-lines">{entry.instructions}</p></article>) : <Empty title="No treatment entries have been published" />}
      <p className="muted">{t('Symptoms, prevention, organic and conventional options, and precautions are shown when included in the catalog text.')}</p></> : <Empty title={t(code ? `No selected catalog entry for ${diseaseName(code)}` : 'Select a disease to continue')} />}
    </section></div></>
}
