import { ArrowUpRight, ImagePlus, ScanLine, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, diseaseName, errorText, isHealthy, useResource } from '../api'
import type { Farm, Scan } from '../api'
import { useAuth } from '../auth'
import { guestModelCard, preloadGuestModel, scanGuestPhoto } from '../guestScanner'
import { saveGuestScan } from './GuestTools'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import TreatmentAdvisorCards from '../components/TreatmentAdvisorCards'
import { useLanguage } from '../i18n'

export default function Scanner() {
  const { t } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [result, setResult] = useState<Scan>()
  const { token } = useAuth()
  const farms = useResource<Farm[]>(token ? '/farms' : null)
  useEffect(() => {
    if (!file) { setPreview(''); return }
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function select(next?: File) {
    setError('')
    setResult(undefined)
    if (next && (!['image/jpeg', 'image/png'].includes(next.type) || !next.size || next.size > 5 * 1024 * 1024)) {
      setError('Choose a nonempty JPEG or PNG image up to 5 MiB.')
      setFile(undefined)
      return
    }
    setFile(next)
    if (next && !token) preloadGuestModel()
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy) return
    const values = new FormData(event.currentTarget)
    const data = new FormData()
    data.append('image', file)
    setError(''); setBusy(true); setResult(undefined)
    try {
      if (!token) {
        const result = await scanGuestPhoto(file, String(values.get('crop_name') || ''))
        setResult(result)
        try { saveGuestScan(result) } catch { setError('This result could not be saved in this browser.') }
        return
      }
      const response = await api.post<Scan>('/detection/predict', data, {
        params: { crop_name: String(values.get('crop_name')).trim() || undefined, farm_id: values.get('farm_id') || undefined },
        timeout: 60_000,
      })
      setResult(response.data)
    } catch (reason) { setError(!token && reason instanceof Error ? reason.message : errorText(reason)) }
    finally { setBusy(false) }
  }
  return <><PageTitle title="AI Plant Scanner" description="Upload a clear photo of one leaf for disease screening." />
    <div className="dashboard-grid scanner-grid">
      <form className="panel scan-form" onSubmit={submit}>
        <div className={`dropzone ${dragging ? 'dragging' : ''} ${preview ? 'with-preview' : ''}`} onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true) }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy && event.dataTransfer.files[0]) select(event.dataTransfer.files[0]) }}>
          {preview ? <img src={preview} alt={t('Selected leaf preview')} /> : <><span className="empty-icon"><ImagePlus size={29} /></span><strong>{t('Drop a leaf image here')}</strong><span>{t('JPEG or PNG · up to 5 MiB')}</span></>}
          {busy && <div className="scanner-overlay"><div className="scan-beam" /><Loading label="Analyzing leaf…" /></div>}
          <input ref={input} hidden type="file" accept="image/jpeg,image/png" onChange={event => { const next = event.currentTarget.files?.[0]; if (next) select(next); event.currentTarget.value = '' }} />
          {!preview && <button className="button button-outline" type="button" onClick={() => input.current?.click()}>{t('Browse device')}</button>}
        </div>
        {file && <div className="file-actions"><span>{file.name}</span><button type="button" className="text-link" disabled={busy} onClick={() => input.current?.click()}>{t('Replace')}</button><button type="button" className="icon-button" disabled={busy} onClick={() => select()} aria-label={t('Remove image')}><Trash2 size={18} /></button></div>}
        <fieldset disabled={busy}><label>{t('Crop name')}<input name="crop_name" placeholder={t('e.g. Tomato')} maxLength={100} /><small>{t('Enter the crop if you know it. Guests can leave it blank to let the model suggest one.')}</small></label>
        {token && <label>{t('Farm')} <select name="farm_id"><option value="">{t('No farm selected')}</option>{farms.data?.map(farm => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>}</fieldset>
        {farms.error && <Notice retry={farms.refresh}>{t('Farm options unavailable.')}</Notice>}
        {error && <Notice>{error}</Notice>}
        {!token && <p className="muted">{t('Guest scans run in your browser. The scanner prepares the')} <a className="text-link" href={guestModelCard}>DINOv2 PlantVillage</a> model by Rodayna Emad Mohamed (CC BY-SA 4.0).</p>}
        <button type="submit" className="button button-dark" disabled={!file || busy}><ScanLine size={19} />{busy ? t('Screening image…') : t('Scan Plant')}</button>
      </form>
      <section className="panel" aria-live="polite"><header className="panel-head"><h2>{t('Screening result')}</h2><ScanLine size={21} /></header>
        {busy ? <><Loading label="Screening in progress" /><p className="muted">{t('Preparing the image and running the model. The first guest scan may take longer while the model downloads.')}</p></> : result ? <div className="scan-result">
          <span className={`tag ${result.uncertain ? 'tag-warning' : ''}`}>{result.uncertain ? t('Uncertain') : isHealthy(result) ? t('Healthy screening result') : t('Disease detected')}</span>
          <h2>{result.uncertain ? t('No reliable classification') : diseaseName(result.predicted_disease)}</h2>
          <dl><div><dt>{t('Crop')}</dt><dd>{result.crop_name || t('Unspecified')}</dd></div><div><dt>{t('Model confidence')}</dt><dd>{result.confidence_percentage == null ? t('Unavailable') : `${result.confidence_percentage}%`}</dd></div></dl>
          <p>{result.explanation}</p>{result.predicted_disease && !isHealthy(result) && <><TreatmentAdvisorCards code={result.predicted_disease} confidence={result.confidence_percentage} uncertain={result.uncertain} compact /><Link className="button button-outline" to={`/app/treatments?code=${encodeURIComponent(result.predicted_disease)}&confidence=${result.confidence_percentage ?? ''}&uncertain=${result.uncertain}`}>{t('Compare treatment choices')} <ArrowUpRight size={17} /></Link></>}
          {result.uncertain && <div className="advisor-notice"><strong>{t('Diagnosis is uncertain')}</strong><p>{t('Retake a clear image or ask an agricultural expert to verify the disease before choosing a treatment.')}</p></div>}
          {result.scan_id !== null && <Link className="text-link" to={`/app/history/${result.scan_id}`}>{t('View saved scan')} <ArrowUpRight size={15} /></Link>}
        </div> : <Empty title="Waiting for a leaf photo" description="Your result and any uncertainty warning will appear here." />}
      </section>
    </div></>
}
