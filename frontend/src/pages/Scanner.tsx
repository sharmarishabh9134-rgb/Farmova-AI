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

export default function Scanner() {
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
          {preview ? <img src={preview} alt="Selected leaf preview" /> : <><span className="empty-icon"><ImagePlus size={29} /></span><strong>Drop a leaf image here</strong><span>JPEG or PNG · up to 5 MiB</span></>}
          {busy && <div className="scanner-overlay"><div className="scan-beam" /><Loading label="Analyzing leaf…" /></div>}
          <input ref={input} hidden type="file" accept="image/jpeg,image/png" onChange={event => { const next = event.currentTarget.files?.[0]; if (next) select(next); event.currentTarget.value = '' }} />
          {!preview && <button className="button button-outline" type="button" onClick={() => input.current?.click()}>Browse device</button>}
        </div>
        {file && <div className="file-actions"><span>{file.name}</span><button type="button" className="text-link" disabled={busy} onClick={() => input.current?.click()}>Replace</button><button type="button" className="icon-button" disabled={busy} onClick={() => select()} aria-label="Remove image"><Trash2 size={18} /></button></div>}
        <fieldset disabled={busy}><label>Crop name<input name="crop_name" placeholder="e.g. Tomato" maxLength={100} /><small>Enter the crop if you know it. Guests can leave it blank to let the model suggest one.</small></label>
        {token && <label>Farm <select name="farm_id"><option value="">No farm selected</option>{farms.data?.map(farm => <option key={farm.id} value={farm.id}>{farm.name}</option>)}</select></label>}</fieldset>
        {farms.error && <Notice retry={farms.refresh}>Farm options unavailable.</Notice>}
        {error && <Notice>{error}</Notice>}
        {!token && <p className="muted">Guest scans run in your browser. The scanner prepares the <a className="text-link" href={guestModelCard}>DINOv2 PlantVillage model</a> by Rodayna Emad Mohamed (CC BY-SA 4.0).</p>}
        <button type="submit" className="button button-dark" disabled={!file || busy}><ScanLine size={19} />{busy ? 'Screening image…' : 'Scan Plant'}</button>
      </form>
      <section className="panel" aria-live="polite"><header className="panel-head"><h2>Screening result</h2><ScanLine size={21} /></header>
        {busy ? <><Loading label="Screening in progress" /><p className="muted">Preparing the image and running the model. The first guest scan may take longer while the model downloads.</p></> : result ? <div className="scan-result">
          <span className={`tag ${result.uncertain ? 'tag-warning' : ''}`}>{result.uncertain ? 'Uncertain' : isHealthy(result) ? 'Healthy screening result' : 'Disease detected'}</span>
          <h2>{result.uncertain ? 'No reliable classification' : diseaseName(result.predicted_disease)}</h2>
          <dl><div><dt>Crop</dt><dd>{result.crop_name || 'Unspecified'}</dd></div><div><dt>Model confidence</dt><dd>{result.confidence_percentage == null ? 'Unavailable' : `${result.confidence_percentage}%`}</dd></div></dl>
          <p>{result.explanation}</p>{result.predicted_disease && !isHealthy(result) && <Link className="button button-outline" to={`/app/treatments?code=${encodeURIComponent(result.predicted_disease)}`}>Look up treatment <ArrowUpRight size={17} /></Link>}
          {result.scan_id !== null && <Link className="text-link" to={`/app/history/${result.scan_id}`}>View saved scan <ArrowUpRight size={15} /></Link>}
        </div> : <Empty title="Waiting for a leaf photo" description="Your result and any uncertainty warning will appear here." />}
      </section>
    </div></>
}
