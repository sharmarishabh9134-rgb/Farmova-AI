import { Box } from 'lucide-react'
import { useState } from 'react'
import { api, errorText, useResource } from '../api'
import type { Alert, Farm, Zone } from '../api'
import { useAuth } from '../auth'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

type Plot = { id: number; name: string; area?: number; alert?: boolean }
const demo: Plot[] = ['Orchard', 'Vegetable beds', 'Cover crops', 'Greenhouse rows', 'Market garden', 'Nursery'].map((name, index) => ({ id: -index - 1, name }))
const farmModelPreview = 'https://img-new.cgtrader.com/items/7796240/0622d5fe35/terrain-village-farm-fields-patch3-pbr-photogrammetry-3d-model-0622d5fe35.webp'
const farmModelPage = 'https://www.cgtrader.com/3d-models/scanned/various/terrain-village-farm-fields-patch3-pbr-photogrammetry'

export default function Field() {
  const { t } = useLanguage()
  const { token } = useAuth()
  const zones = useResource<Zone[]>(token ? '/field/zones' : null)
  const farms = useResource<Farm[]>(token ? '/farms' : null)
  const alerts = useResource<Alert[]>(token ? '/field/alerts' : null)
  const [farmId, setFarmId] = useState<number>()
  const [showDemo, setShowDemo] = useState(false)
  const demoMode = !token || showDemo
  const [selected, setSelected] = useState<number>()
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const farm = farms.data?.find(item => item.id === farmId) || farms.data?.[0]
  const live = zones.data?.filter(zone => zone.farm_id === farm?.id) || []
  const plots = demoMode ? demo : live.map(zone => ({ id: zone.id, name: zone.name, area: zone.area_hectares, alert: alerts.data?.some(alert => alert.zone_id === zone.id && !alert.acknowledged) }))
  const current = plots.find(plot => plot.id === selected)
  const currentAlerts = current && !demoMode ? alerts.data?.filter(alert => alert.zone_id === current.id && !alert.acknowledged) : []
  return <><PageTitle title="3D Field View" description="View a photogrammetry field image and select a crop zone to inspect its records." action={token && <button className="button button-outline" onClick={() => { setShowDemo(!demoMode); setSelected(undefined) }}><Box size={17} /> {t(demoMode ? 'Show my fields' : 'Open demo farm')}</button>} />
    {!demoMode && <>{zones.error && <Notice retry={zones.refresh}>{zones.error}</Notice>}{farms.error && <Notice retry={farms.refresh}>{farms.error}</Notice>}{alerts.error && <Notice retry={alerts.refresh}>{alerts.error}</Notice>}
      {farm && <label className="standalone-label">{t('Farm')}<select value={farm.id} onChange={event => { setFarmId(Number(event.target.value)); setSelected(undefined) }}>{farms.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}</>}
    <div className="dashboard-grid scanner-grid"><section className="panel field-panel"><header className="panel-head"><h2>{demoMode ? t('Demo farm') : farm?.name || t('Your field')}</h2></header>
      {plots.length ? <><figure className="field-photo"><img src={farmModelPreview} alt={t('Photogrammetry preview of a village farm field')} loading="lazy" /><figcaption>{t('Photogrammetry field reference')} · <a href={farmModelPage} target="_blank" rel="noreferrer">{t('View model on CGTrader')}</a></figcaption></figure>
        <p className="muted">{t(demoMode ? 'Demo data · Illustrative zones and layout.' : 'Illustrative layout · Zone names, areas and alerts come from your account.')}</p>
        <div className="suggestions" aria-label={t('Select zone')}>{plots.map(plot => <button aria-pressed={plot.id === selected} className="tag" key={plot.id} onClick={() => setSelected(plot.id)}>{plot.name}</button>)}</div></> :
        zones.loading || farms.loading ? <Loading /> : <Empty title="No zones to visualize" action={<button className="button button-outline" onClick={() => setShowDemo(true)}>{t('Open demo farm')}</button>} />}
    </section><section className="panel"><header className="panel-head"><h2>{t('Zone information')}</h2></header>{error && <Notice>{error}</Notice>}
      {current ? <><h3>{current.name}</h3>{current.area != null && <p>{current.area} ha</p>}<p>{t(demoMode ? 'Demo zone · No measured crop health.' : current.alert ? 'Active field alerts recorded.' : alerts.loading ? 'Checking field alerts…' : alerts.error ? 'Field alerts unavailable.' : 'No active field alerts recorded. Crop health is unassessed.')}</p>
      {currentAlerts?.map(alert => <article className="treatment-entry" key={alert.id}><span className="tag tag-warning">{alert.severity}</span><p>{alert.message}</p><button className="text-link" disabled={saving} onClick={async () => { setSaving(true); setError(''); try { await api.put(`/field/alerts/${alert.id}/acknowledgement`); alerts.refresh() } catch (reason) { setError(errorText(reason)) } finally { setSaving(false) } }}>{t('Acknowledge alert')}</button></article>)}</> : <Empty title="Select a zone" />}</section></div></>
}
