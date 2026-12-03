import { ArrowLeft, ImageOff, Search, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, dateLabel, diseaseName, errorText, isHealthy, useResource } from '../api'
import type { Scan } from '../api'
import { ActionLink, Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

const Thumbnail = () => { const { t } = useLanguage(); return <span className="history-thumb" title={t('The API does not serve stored images')}><ImageOff size={20} aria-label={t('Thumbnail unavailable')} /></span> }

export default function History() {
  const { t } = useLanguage()
  const { scanId } = useParams()
  const navigate = useNavigate()
  const scans = useResource<Scan[]>(scanId ? null : '/detection/history?limit=100')
  const item = useResource<Scan>(scanId ? `/detection/history/${encodeURIComponent(scanId)}` : null)
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState('all')
  const [deleting, setDeleting] = useState<number | null>(null)
  const [error, setError] = useState('')
  async function remove(id: number | null) {
    if (id == null || deleting !== null || !window.confirm(t('Delete this scan and its stored image?'))) return
    setDeleting(id); setError('')
    try { await api.delete(`/detection/history/${id}`); if (scanId) navigate('/app/history'); else scans.refresh() }
    catch (reason) { setError(errorText(reason)) } finally { setDeleting(null) }
  }
  const visible = scans.data?.filter(scan =>
    `${scan.crop_name || ''} ${diseaseName(scan.predicted_disease)}`.toLowerCase().includes(query.trim().toLowerCase()) &&
    (status === 'all' || (status === 'healthy' ? isHealthy(scan) : !!scan.predicted_disease && !isHealthy(scan))))
  if (scanId) return <><PageTitle title="Scan details" description="Review the saved model output." action={<Link to="/app/history" className="button button-outline"><ArrowLeft size={16} /> {t('History')}</Link>} />
    {error && <Notice>{error}</Notice>}{item.loading ? <Loading /> : item.error ? <Notice retry={item.refresh}>{item.error}</Notice> : item.data && <section className="panel scan-result"><Thumbnail /><h2>{diseaseName(item.data.predicted_disease)}</h2><dl>
      <div><dt>{t('Crop')}</dt><dd>{item.data.crop_name || t('Unspecified')}</dd></div><div><dt>{t('Model confidence')}</dt><dd>{item.data.confidence_percentage == null ? t('Unavailable') : `${item.data.confidence_percentage}%`}</dd></div><div><dt>{t('Date')}</dt><dd>{dateLabel(item.data.timestamp)}</dd></div></dl><p>{item.data.explanation}</p>
      {item.data.predicted_disease && !isHealthy(item.data) && <ActionLink to={`/app/treatments?code=${encodeURIComponent(item.data.predicted_disease)}`}>{t('Look up treatment')}</ActionLink>}
      <button className="button button-danger" disabled={deleting !== null} onClick={() => remove(item.data?.scan_id ?? null)}><Trash2 size={17} /> {t('Delete scan')}</button></section>}</>
  return <><PageTitle title="Scan history" description="Search the latest saved leaf screenings." action={<Link to="/app/scanner" className="button button-dark">{t('New scan')}</Link>} />
    {error && <Notice>{error}</Notice>}
    <section className="panel"><div className="toolbar"><label className="search-field"><Search size={18} /><input aria-label={t('Search scans')} placeholder={t('Search crop or disease')} value={query} onChange={event => setQuery(event.target.value)} /></label><select aria-label={t('Filter by result')} value={status} onChange={event => setStatus(event.target.value)}><option value="all">{t('All results')}</option><option value="healthy">{t('Healthy')}</option><option value="affected">{t('Disease detected')}</option></select></div>
    {scans.loading ? <Loading /> : scans.error ? <Notice retry={scans.refresh}>{scans.error}</Notice> : visible?.length ? <div className="table-scroll"><table><thead><tr><th>{t('Result')}</th><th>{t('Crop')}</th><th>{t('Confidence')}</th><th>{t('Date')}</th><th>{t('Actions')}</th></tr></thead><tbody>{visible.map(scan => <tr key={scan.scan_id}><td><span className="table-label"><Thumbnail />{diseaseName(scan.predicted_disease)}</span></td><td>{scan.crop_name || '—'}</td><td>{scan.confidence_percentage == null ? '—' : `${scan.confidence_percentage}%`}</td><td>{dateLabel(scan.timestamp)}</td><td><span className="row-actions"><ActionLink to={`/app/history/${scan.scan_id}`}>{t('Details')}</ActionLink><button className="icon-button" aria-label={t('Delete scan')} disabled={deleting !== null} onClick={() => remove(scan.scan_id)}><Trash2 size={17} /></button></span></td></tr>)}</tbody></table></div> : <Empty title={t(scans.data?.length ? 'No matching scans' : 'No saved scans yet')} />}</section></>
}
