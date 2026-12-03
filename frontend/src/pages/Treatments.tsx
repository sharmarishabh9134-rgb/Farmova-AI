import { BookOpen, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Empty, PageTitle } from '../components/ui'
import TreatmentAdvisorCards from '../components/TreatmentAdvisorCards'
import { getLocalTreatmentReport, normalizeTreatmentCode, verifiedTreatmentDiseases } from '../data/treatments'
import { useLanguage } from '../i18n'

const defaultCode = verifiedTreatmentDiseases[0]?.code || ''

export default function Treatments() {
  const { t } = useLanguage()
  const [params] = useSearchParams()
  const [query, setQuery] = useState('')
  const [selectedCode, setSelectedCode] = useState(() => normalizeTreatmentCode(params.get('code') || defaultCode))
  useEffect(() => {
    setSelectedCode(normalizeTreatmentCode(params.get('code') || defaultCode))
  }, [params])
  const report = getLocalTreatmentReport(selectedCode)
  const visible = verifiedTreatmentDiseases.filter(item =>
    (item.name + item.code).toLowerCase().includes(query.trim().toLowerCase()))
  const confidenceText = params.get('confidence')
  const hasConfidence = confidenceText !== null && confidenceText.trim() !== '' && Number.isFinite(Number(confidenceText))
  const diagnosisUncertain = params.get('uncertain') === 'true' || (hasConfidence && Number(confidenceText) < 80)

  return <><PageTitle title="Affordable Treatment Advisor" description="Compare source-backed prevention and treatment choices. Prices appear only when a dependable dated source is available." />
    <div className="dashboard-grid"><section className="panel"><header className="panel-head"><h2>{t('Disease catalog')}</h2><BookOpen size={20} /></header>
      <label className="search-field"><Search size={18} /><input aria-label={t('Search disease catalog')} placeholder={t('Search diseases')} value={query} onChange={event => setQuery(event.target.value)} /></label>
      {visible.length ? <div className="choice-list">{visible.map(item => <button key={item.code} aria-pressed={selectedCode === item.code} onClick={() => setSelectedCode(item.code)}>{item.name}</button>)}</div> : <Empty title={t('No matching diseases')} />}
      <p className="muted">Only crop and disease combinations with verified reference guidance are listed.</p>
    </section><section className="panel advisor-main-panel"><header className="panel-head"><h2>{report?.disease || t('Treatment guidance')}</h2></header>
      {report ? <>
        {diagnosisUncertain ? <div className="advisor-notice"><strong>Diagnosis is uncertain</strong><p>Retake a clear, well-lit image or ask a local agricultural expert to verify the disease before choosing a treatment.</p></div> : <TreatmentAdvisorCards code={selectedCode} />}
        {!diagnosisUncertain && report.options.length > 1 && <div className="advisor-comparison"><h3>Compare treatment choices</h3><div className="comparison-table-wrap"><table><thead><tr><th>Category</th><th>Option</th><th>Approximate cost</th><th>Cost basis</th></tr></thead><tbody>{report.options.map(option => <tr key={option.id}><td>{option.category === 'low_cost' ? 'Low-cost' : option.category === 'organic_biological' ? 'Biological' : 'Standard'}</td><td>{option.name}</td><td>{option.approximate_cost_inr == null ? 'Price not available' : `₹${option.approximate_cost_inr} ${option.cost_unit}`}</td><td>{option.cost_basis}</td></tr>)}</tbody></table></div><p>{report.price_comparison}</p></div>}
      </> : <Empty title={'No source-verified options for ' + selectedCode} description="Ask a local agricultural expert to verify the diagnosis and recommend locally registered treatment." />}
    </section></div></>
}
