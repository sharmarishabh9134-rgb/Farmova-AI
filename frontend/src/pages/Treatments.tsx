import { BookOpen, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { diseaseName, useResource } from '../api'
import type { Disease, TreatmentAdvisor } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import TreatmentAdvisorCards from '../components/TreatmentAdvisorCards'
import { useLanguage } from '../i18n'

export default function Treatments() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [selectedCode, setSelectedCode] = useState(params.get('code') || '')
  useEffect(() => { if (params.get('code')) setSelectedCode(params.get('code') || '') }, [params])
  const catalog = useResource<Disease[]>('/diseases')
  const report = useResource<TreatmentAdvisor>(selectedCode ? `/treatments/by-code/${encodeURIComponent(selectedCode)}` : null)
  const visible = catalog.data?.filter(item => (item.name + item.code).toLowerCase().includes(query.trim().toLowerCase()))
  return <><PageTitle title="Affordable Treatment Advisor" description="Compare source-backed prevention and treatment choices. Prices appear only when a dependable dated source is available." />
    <div className="dashboard-grid"><section className="panel"><header className="panel-head"><h2>{t('Disease catalog')}</h2><BookOpen size={20} /></header><label className="search-field"><Search size={18} /><input aria-label={t('Search disease catalog')} placeholder={t('Search diseases')} value={query} onChange={event => setQuery(event.target.value)} /></label>
      {catalog.loading ? <Loading /> : catalog.error ? <Notice retry={catalog.refresh}>{catalog.error}</Notice> : visible?.length ? <div className="choice-list">{visible.map(item => <button key={item.id} aria-pressed={selectedCode.toLowerCase() === item.code.toLowerCase()} onClick={() => setSelectedCode(item.code)}>{item.name}</button>)}</div> : <Empty title={t(catalog.data?.length ? 'No matching diseases' : 'The catalog is empty')} />}
    </section><section className="panel advisor-main-panel"><header className="panel-head"><h2>{selectedCode ? diseaseName(selectedCode) : t('Treatment guidance')}</h2></header>
      {selectedCode ? report.loading ? <Loading /> : report.error ? <Notice retry={report.refresh}>{report.error}</Notice> : report.data ? <>
        {params.get('uncertain') === 'true' || (params.get('confidence') && Number(params.get('confidence')) < 80) ? <div className="advisor-notice"><strong>Diagnosis is uncertain</strong><p>Retake a clear, well-lit image or ask a local agricultural expert to verify the disease before choosing a treatment.</p></div> : <TreatmentAdvisorCards code={selectedCode} confidence={params.get('confidence') ? Number(params.get('confidence')) : null} uncertain={params.get('uncertain') === 'true'} />}
        {report.data.options.length > 1 && <div className="advisor-comparison"><h3>Compare treatment choices</h3><div className="comparison-table-wrap"><table><thead><tr><th>Category</th><th>Option</th><th>Approximate cost</th><th>Cost basis</th></tr></thead><tbody>{report.data.options.map(option => <tr key={option.id}><td>{option.category === 'low_cost' ? 'Low-cost' : option.category === 'organic_biological' ? 'Biological' : 'Standard'}</td><td>{option.name}</td><td>{option.approximate_cost_inr == null ? 'Price not available' : `₹${option.approximate_cost_inr} ${option.cost_unit}`}</td><td>{option.cost_basis}</td></tr>)}</tbody></table></div><p>{report.data.price_comparison}</p></div>}
      </> : <Empty title={`No source-verified options for ${diseaseName(selectedCode)}`} description="Ask a local agricultural expert to verify the diagnosis and recommend locally registered treatment." /> : <Empty title={t('Select a disease to continue')} description="Treatment guidance is available only for crop and disease combinations covered by the verified reference catalog." />}
    </section></div></>
}
