import { MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { api, errorText, useResource } from '../api'
import type { Crop, Farm } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

export default function Farms() {
  const { t } = useLanguage()
  const farms = useResource<Farm[]>('/farms')
  const crops = useResource<Crop[]>('/crops')
  const [editor, setEditor] = useState<Farm | 'new' | null>(null)
  const [cropEditor, setCropEditor] = useState<{ farm: Farm; crop?: Crop }>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const current = editor === 'new' ? null : editor
  const selectedCrop = cropEditor?.crop
  async function submitFarm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const area = String(form.get('area')).trim()
    const unit = String(form.get('unit')).trim()
    if (Boolean(area) !== Boolean(unit)) { setError(t('Enter total land area and select its unit together.')); return }
    const payload = {
      name: String(form.get('name')).trim(), location: String(form.get('location')).trim() || null,
      latitude: Number(form.get('latitude')), longitude: Number(form.get('longitude')),
      total_land_area: area ? Number(area) : null, land_area_unit: unit || null,
      soil_type: String(form.get('soil')).trim() || null, description: String(form.get('description')).trim() || null,
    }
    setBusy(true); setError('')
    try { if (current) await api.put(`/farms/${current.id}`, payload); else await api.post('/farms', payload); setEditor(null); farms.refresh() }
    catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function submitCrop(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!cropEditor) return
    const form = new FormData(event.currentTarget)
    const planting = String(form.get('planting_date'))
    const harvest = String(form.get('expected_harvest_date'))
    if (planting && harvest && harvest < planting) { setError(t('Harvest date must be on or after planting.')); return }
    const payload = {
      farm_id: cropEditor.farm.id, name: String(form.get('name')).trim(), variety: String(form.get('variety')).trim() || null,
      planting_date: planting || null, expected_harvest_date: harvest || null,
      cultivated_area: form.get('cultivated_area') ? Number(form.get('cultivated_area')) : null, status: form.get('status') || null,
    }
    setBusy(true); setError('')
    try { if (selectedCrop) await api.put(`/crops/${selectedCrop.id}`, payload); else await api.post('/crops', payload); setCropEditor(undefined); crops.refresh() }
    catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  async function remove(type: 'farms' | 'crops', id: number) {
    if (!window.confirm(t(type === 'farms' ? 'Delete this farm and its crops and zones?' : 'Delete this crop?'))) return
    setBusy(true); setError('')
    try {
      await api.delete(`/${type}/${id}`)
      setEditor(null); setCropEditor(undefined); farms.refresh(); crops.refresh()
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false) }
  }
  return <><PageTitle title="My Farms" description="Manage farms, location coordinates, and crop planting records." action={<button className="button button-dark" disabled={busy} onClick={() => { setCropEditor(undefined); setEditor('new'); setError('') }}><Plus size={18} /> {t('Add farm')}</button>} />
    {error && <Notice>{error}</Notice>}
    {editor && <form key={current?.id ?? 'new'} className="panel edit-form" onSubmit={submitFarm}><h2>{t(current ? 'Edit farm' : 'New farm')}</h2><fieldset disabled={busy} className="form-grid">
      <label>{t('Name')}<input name="name" maxLength={100} required defaultValue={current?.name} /></label><label>{t('Location')}<input name="location" maxLength={200} defaultValue={current?.location || ''} /></label>
      <label>Latitude<input name="latitude" type="number" required min="-90" max="90" step="any" defaultValue={current?.latitude} /></label><label>Longitude<input name="longitude" type="number" required min="-180" max="180" step="any" defaultValue={current?.longitude} /></label>
      <label>{t('Total land area')}<input name="area" type="number" min="0.000001" step="any" defaultValue={current?.total_land_area ?? ''} /></label><label>{t('Area unit')}<select name="unit" defaultValue={current?.land_area_unit || ''}><option value="">{t('Select unit')}</option><option value="hectare">{t('Hectares')}</option><option value="acre">{t('Acres')}</option><option value="square_meter">{t('Square meters')}</option></select></label>
      <label>{t('Soil type')}<input name="soil" maxLength={100} defaultValue={current?.soil_type || ''} /></label><label>{t('Description')}<textarea name="description" maxLength={2000} defaultValue={current?.description || ''} /></label>
    </fieldset><div className="row-actions"><button className="button button-dark" disabled={busy}>{t('Save farm')}</button><button className="button button-outline" type="button" disabled={busy} onClick={() => setEditor(null)}>{t('Cancel')}</button></div></form>}
    {cropEditor && <form key={selectedCrop?.id ?? `crop-${cropEditor.farm.id}`} className="panel edit-form" onSubmit={submitCrop}><h2>{t(selectedCrop ? 'Edit crop' : 'Add crop')} · {cropEditor.farm.name}</h2><fieldset disabled={busy} className="form-grid">
      <label>{t('Crop name')}<input name="name" required maxLength={100} defaultValue={selectedCrop?.name} /></label><label>{t('Variety')}<input name="variety" maxLength={100} defaultValue={selectedCrop?.variety || ''} /></label>
      <label>{t('Planting date')}<input name="planting_date" type="date" defaultValue={selectedCrop?.planting_date || ''} /></label><label>{t('Expected harvest date')}<input name="expected_harvest_date" type="date" defaultValue={selectedCrop?.expected_harvest_date || ''} /></label>
      <label>{t('Cultivated area (ha)')}<input name="cultivated_area" type="number" min="0.000001" step="any" defaultValue={selectedCrop?.cultivated_area ?? ''} /></label><label>{t('Status')}<select name="status" defaultValue={selectedCrop?.status || ''}><option value="">{t('Unspecified')}</option>{['planned', 'planted', 'growing', 'harvested', 'failed'].map(status => <option key={status}>{t(status)}</option>)}</select></label>
    </fieldset><div className="row-actions"><button className="button button-dark" disabled={busy}>{t('Save crop')}</button><button className="button button-outline" type="button" disabled={busy} onClick={() => setCropEditor(undefined)}>{t('Cancel')}</button></div></form>}
    {farms.loading ? <Loading /> : farms.error ? <Notice retry={farms.refresh}>{farms.error}</Notice> : !farms.data?.length ? <div className="panel"><Empty title="No farms added yet" description="Add a farm to manage its crops and fetch its forecast." /></div> : <div className="dashboard-grid">{farms.data.map(farm => <section className="panel farm-card" key={farm.id}>
      <header className="panel-head"><h2>{farm.name}</h2><div className="row-actions"><button className="icon-button" aria-label={`${t('Edit farm')}: ${farm.name}`} disabled={busy} onClick={() => { setCropEditor(undefined); setEditor(farm); setError('') }}><Pencil size={17} /></button><button className="icon-button" aria-label={`${t('Delete farm')}: ${farm.name}`} disabled={busy} onClick={() => remove('farms', farm.id)}><Trash2 size={17} /></button></div></header>
      <p className="location"><MapPin size={16} />{farm.location || `${farm.latitude}, ${farm.longitude}`}</p><p>{farm.description}</p>
      <header className="panel-head"><h3>{t('Crops')}</h3><button className="text-link" disabled={busy} onClick={() => { setEditor(null); setCropEditor({ farm }); setError('') }}><Plus size={16} /> {t('Add crop')}</button></header>
      {crops.loading ? <Loading /> : crops.error ? <Notice retry={crops.refresh}>{crops.error}</Notice> : crops.data?.some(crop => crop.farm_id === farm.id) ? <ul className="record-list">{crops.data.filter(crop => crop.farm_id === farm.id).map(crop => <li key={crop.id}><span><strong>{crop.name}</strong><small>{crop.status ? t(crop.status) : t('Status unspecified')}</small></span><span className="row-actions"><button className="icon-button" aria-label={`${t('Edit crop')}: ${crop.name}`} disabled={busy} onClick={() => { setEditor(null); setCropEditor({ farm, crop }); setError('') }}><Pencil size={16} /></button><button className="icon-button" aria-label={`${t('Delete crop')}: ${crop.name}`} disabled={busy} onClick={() => remove('crops', crop.id)}><Trash2 size={16} /></button></span></li>)}</ul> : <p className="muted">{t('No crops recorded.')}</p>}
    </section>)}</div>}
  </>
}
