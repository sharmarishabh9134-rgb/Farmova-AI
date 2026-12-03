import { ShieldCheck } from 'lucide-react'
import type { TreatmentOption } from '../api'
import { getLocalTreatmentReport } from '../data/treatments'
import { Empty } from './ui'

const categories: { id: TreatmentOption['category']; title: string }[] = [
  { id: 'low_cost', title: 'Low-cost options' },
  { id: 'organic_biological', title: 'Organic and biological' },
  { id: 'standard', title: 'Standard treatments' },
]

export default function TreatmentAdvisorCards({ code, confidence, uncertain, compact = false }: { code: string; confidence?: number | null; uncertain?: boolean; compact?: boolean }) {
  const diagnosisUncertain = Boolean(uncertain || (confidence != null && confidence < 80))
  const report = diagnosisUncertain ? undefined : getLocalTreatmentReport(code)
  if (diagnosisUncertain) return <aside className="advisor-notice"><strong>Diagnosis is uncertain</strong><p>Retake a clear, well-lit image or ask a local agricultural expert to verify the disease before choosing a treatment.</p></aside>
  if (!report) return <div className="advisor-inline"><Empty title="No source-verified options are available for this disease" /></div>
  return <section className={`advisor-section ${compact ? 'advisor-compact' : ''}`}>
    <header className="advisor-heading"><div><span className="eyebrow">Treatment advisor</span><h3>{report.crop} · {report.disease}</h3></div><ShieldCheck size={23} /></header>
    <p className="muted">{report.diagnosis_note}</p>
    {categories.map(category => {
      const options = report.options.filter(option => option.category === category.id)
      if (!options.length) return null
      return <div className="advisor-category" key={category.id}><h4>{category.title}</h4><div className="advisor-cards">{options.map(option => <article className="advisor-card" key={option.id}>
        <div className="advisor-card-title"><h5>{option.name}</h5><span className="advisor-cost">{option.approximate_cost_inr == null ? 'Price not available' : `₹${option.approximate_cost_inr} ${option.cost_unit}`}</span></div>
        <p>{option.benefits}</p><dl><div><dt>Application guidance</dt><dd>{option.guidance}</dd></div><div><dt>Safety</dt><dd>{option.safety}</dd></div><div><dt>Cost information</dt><dd>{option.cost_basis}{option.cost_as_of ? ` · ${option.cost_as_of}` : ''}</dd></div></dl>
        <div className="advisor-sources">{report.sources.filter(source => option.source_ids.includes(source.id)).map(source => <a key={source.id} href={source.url} target="_blank" rel="noopener noreferrer">{source.name} <small>· {source.published}</small></a>)}</div>
      </article>)}</div></div>
    })}
    {!report.options.length && <Empty title="No source-verified treatment options are available" />}
    <p className="advisor-safety-note">{report.safety_note}</p>
  </section>
}
