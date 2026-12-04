import { ArrowUpRight, ImagePlus, ScanLine, Trash2 } from 'lucide-react'
import { env, InferenceSession, Tensor } from 'onnxruntime-web'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, diseaseName, errorText, isHealthy } from '../api'
import type { Scan } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import TreatmentAdvisorCards from '../components/TreatmentAdvisorCards'
import { useLanguage } from '../i18n'
import { saveLocalScan } from './LocalTools'

type GuestModel = { session: InferenceSession; labels: string[] }
let guestModel: Promise<GuestModel> | undefined

async function loadGuestModel(): Promise<GuestModel> {
  if (!guestModel) {
    guestModel = (async () => {
      const root = `${import.meta.env.BASE_URL}models/guest/`
      const [configResponse, modelResponse] = await Promise.all([
        fetch(`${root}config.json`),
        fetch(`${root}onnx/model_with_features.onnx`),
      ])
      if (!configResponse.ok || !modelResponse.ok) throw new Error('The leaf screening model could not be downloaded. Check your connection and try again.')
      const config = await configResponse.json() as { id2label?: Record<string, string> }
      const labels = Object.entries(config.id2label ?? []).sort(([a], [b]) => Number(a) - Number(b)).map(([, label]) => label)
      if (labels.length !== 38) throw new Error('The leaf screening model is unavailable. Please try again later.')

      env.wasm.numThreads = 1
      env.wasm.wasmPaths = root
      const bytes = await modelResponse.arrayBuffer()
      const session = await InferenceSession.create(bytes, { executionProviders: ['wasm'] })
      return { session, labels }
    })().catch(reason => {
      guestModel = undefined
      throw reason
    })
  }
  return guestModel
}

function normalizedCrop(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/s$/, '')
}

async function screenLeaf(file: File, cropName: string): Promise<Scan> {
  const { session, labels } = await loadGuestModel()
  const image = await createImageBitmap(file)
  try {
    const scale = 256 / Math.min(image.width, image.height)
    const width = Math.round(image.width * scale)
    const height = Math.round(image.height * scale)
    const canvas = document.createElement('canvas')
    canvas.width = 224; canvas.height = 224
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('This browser could not prepare the image. Try another browser.')
    context.drawImage(image, Math.floor((width - 224) / 2) * -1, Math.floor((height - 224) / 2) * -1, width, height)
    const pixels = context.getImageData(0, 0, 224, 224).data
    const input = new Float32Array(3 * 224 * 224)
    const mean = [0.485, 0.456, 0.406]
    const deviation = [0.229, 0.224, 0.225]
    for (let i = 0; i < 224 * 224; i++) {
      input[i] = (pixels[i * 4] / 255 - mean[0]) / deviation[0]
      input[224 * 224 + i] = (pixels[i * 4 + 1] / 255 - mean[1]) / deviation[1]
      input[2 * 224 * 224 + i] = (pixels[i * 4 + 2] / 255 - mean[2]) / deviation[2]
    }
    const output = await session.run({ pixel_values: new Tensor('float32', input, [1, 3, 224, 224]) })
    const logits = output.logits?.data
    if (!(logits instanceof Float32Array) || logits.length !== labels.length || !Array.from(logits).every(Number.isFinite)) throw new Error('The leaf screening model returned an invalid result. Please try again.')

    const crop = normalizedCrop(cropName)
    const candidates = labels.map((label, index) => ({ label, index })).filter(({ label }) => normalizedCrop(label.split('___')[0]) === crop)
    const timestamp = new Date().toISOString()
    if (!candidates.length) {
      return { success: true, scan_id: null, predicted_disease: null, confidence_percentage: null, crop_name: cropName, uncertain: true, explanation: 'This crop is not supported by the screening model. Check the crop name or use an agricultural expert for advice.', timestamp, farm_id: null, image_reference: null }
    }

    const maximum = Math.max(...Array.from(logits))
    const exponentials = Array.from(logits, value => Math.exp(value - maximum))
    const denominator = exponentials.reduce((sum, value) => sum + value, 0)
    const best = candidates.reduce((selected, item) => exponentials[item.index] > exponentials[selected.index] ? item : selected)
    const confidence = Math.round((exponentials[best.index] / denominator) * 100)
    const uncertain = confidence < 55
    return {
      success: true, scan_id: null, predicted_disease: best.label.replaceAll(' ', '_'),
      confidence_percentage: confidence, crop_name: cropName, uncertain,
      explanation: uncertain
        ? 'The model could not make a reliable screening. Try a clear, close photo of one leaf; confirm any suspected disease with a local agricultural expert.'
        : 'This is an AI screening result, not a confirmed diagnosis. Model performance can vary on field photos; verify before treating the crop.',
      timestamp, farm_id: null, image_reference: null,
    }
  } finally { image.close() }
}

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
    const cropName = String(values.get('crop_name')).trim()
    setError(''); setBusy(true); setResult(undefined)
    try {
      let screening: Scan
      if (import.meta.env.VITE_GITHUB_PAGES === 'true') {
        screening = await screenLeaf(file, cropName)
      } else {
        const data = new FormData()
        data.append('image', file)
        const response = await api.post<Scan>('/detection/public-predict', data, {
          params: { crop_name: cropName || undefined },
          timeout: 60_000,
        })
        screening = response.data
      }
      setResult(screening)
      if (screening.success) saveLocalScan(screening)
    } catch (reason) { setError(import.meta.env.VITE_GITHUB_PAGES === 'true' && reason instanceof Error ? reason.message : errorText(reason)) }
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
          <p>{result.explanation}</p>{result.predicted_disease && !result.uncertain && !isHealthy(result) && <><TreatmentAdvisorCards code={result.predicted_disease} confidence={result.confidence_percentage} uncertain={result.uncertain} compact /><Link className="button button-outline" to={`/app/treatments?code=${encodeURIComponent(result.predicted_disease)}&confidence=${result.confidence_percentage ?? ''}&uncertain=${result.uncertain}`}>{t('Compare treatment choices')} <ArrowUpRight size={17} /></Link></>}
          {result.uncertain && <div className="advisor-notice"><strong>{t('Diagnosis is uncertain')}</strong><p>{t('Retake a clear image or ask an agricultural expert to verify the disease before choosing a treatment.')}</p></div>}
          {result.success && <Link className="text-link" to="/app/history">{t('View saved scan')} <ArrowUpRight size={15} /></Link>}
        </div> : <Empty title="Waiting for a leaf photo" description="Your result and any uncertainty warning will appear here." />}
      </section>
    </div></>
}


