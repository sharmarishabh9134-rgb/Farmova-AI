import { ArrowUpRight, ImagePlus, ScanLine, Trash2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, diseaseName, errorText, isHealthy } from '../api'
import type { Scan } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import TreatmentAdvisorCards from '../components/TreatmentAdvisorCards'
import { useLanguage } from '../i18n'
import { saveLocalScan } from './LocalTools'

export default function Scanner() {
  const { t } = useLanguage()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File>()
  const [preview, setPreview] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [result, setResult] = useState<Scan>()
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
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!file || busy) return
    const values = new FormData(event.currentTarget)
    const data = new FormData()
    data.append('image', file)
    setError(''); setBusy(true); setResult(undefined)
    try {
      const response = await api.post<Scan>('/detection/public-predict', data, {
        params: { crop_name: String(values.get('crop_name')).trim() || undefined },
        timeout: 60_000,
      })
      setResult(response.data)
      if (response.data.success) saveLocalScan(response.data)
    } catch (reason) { setError(errorText(reason)) }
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
        <fieldset disabled={busy}><label>{t('Crop name')}<input name="crop_name" placeholder={t('e.g. Tomato')} maxLength={100} required /><small>{t('Enter the crop name to screen the image against its disease classes.')}</small></label></fieldset>
        {error && <Notice>{error}</Notice>}
        <button type="submit" className="button button-dark" disabled={!file || busy}><ScanLine size={19} />{busy ? t('Screening image…') : t('Scan Plant')}</button>
      </form>
      <section className="panel" aria-live="polite"><header className="panel-head"><h2>{t('Screening result')}</h2><ScanLine size={21} /></header>
        {busy ? <><Loading label="Screening in progress" /><p className="muted">{t('Preparing the image and running the configured disease model.')}</p></> : result ? <div className="scan-result">
          <span className={`tag ${result.uncertain ? 'tag-warning' : ''}`}>{result.uncertain ? t('Uncertain') : isHealthy(result) ? t('Healthy screening result') : t('Disease detected')}</span>
          <h2>{result.uncertain ? t('No reliable classification') : diseaseName(result.predicted_disease)}</h2>
          <dl><div><dt>{t('Crop')}</dt><dd>{result.crop_name || t('Unspecified')}</dd></div><div><dt>{t('Model confidence')}</dt><dd>{result.confidence_percentage == null ? t('Unavailable') : `${result.confidence_percentage}%`}</dd></div></dl>
          <p>{result.explanation}</p>{result.predicted_disease && !isHealthy(result) && <><TreatmentAdvisorCards code={result.predicted_disease} confidence={result.confidence_percentage} uncertain={result.uncertain} compact /><Link className="button button-outline" to={`/app/treatments?code=${encodeURIComponent(result.predicted_disease)}&confidence=${result.confidence_percentage ?? ''}&uncertain=${result.uncertain}`}>{t('Compare treatment choices')} <ArrowUpRight size={17} /></Link></>}
          {result.uncertain && <div className="advisor-notice"><strong>{t('Diagnosis is uncertain')}</strong><p>{t('Retake a clear image or ask an agricultural expert to verify the disease before choosing a treatment.')}</p></div>}
          {result.success && <Link className="text-link" to="/app/history">{t('View saved scan')} <ArrowUpRight size={15} /></Link>}
        </div> : <Empty title="Waiting for a leaf photo" description="Your result and any uncertainty warning will appear here." />}
      </section>
    </div></>
}
