import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import { Box, RotateCcw } from 'lucide-react'
import { Component, useState } from 'react'
import type { ReactNode } from 'react'
import { api, errorText, useResource } from '../api'
import type { Alert, Farm, Zone } from '../api'
import { useAuth } from '../auth'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

type Plot = { id: number; name: string; area?: number; alert?: boolean }
const demo: Plot[] = ['Orchard', 'Vegetable beds', 'Cover crops', 'Greenhouse rows', 'Market garden', 'Nursery'].map((name, index) => ({ id: -index - 1, name }))

class SceneBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? <Empty title="3D rendering unavailable" description="You can still select a field zone below." /> : this.props.children }
}

function FarmScene({ plots, selected, choose }: { plots: Plot[]; selected?: number; choose: (id: number) => void }) {
  const rows = Math.max(2, Math.ceil(plots.length / 3))
  const depth = rows * 2.05 + 0.85
  return <Canvas orthographic camera={{ position: [8, 8, 9], zoom: rows > 3 ? 29 : 43, near: 0.1, far: 100 }} dpr={[1, 1.7]} fallback={<Empty title="WebGL is unavailable" />}>
    <color attach="background" args={['#e7eddf']} /><ambientLight intensity={1.65} /><directionalLight position={[4, 6, 2]} intensity={2.2} />
    <OrbitControls makeDefault minZoom={18} maxZoom={100} minPolarAngle={0.25} maxPolarAngle={1.42} enablePan={false} />
    <mesh position={[0, -0.17, 0]}><boxGeometry args={[8.6, 0.35, depth]} /><meshStandardMaterial color="#5a7350" /></mesh>
    <mesh position={[0, 0.018, 0]}><boxGeometry args={[0.28, 0.07, depth - 0.15]} /><meshStandardMaterial color="#66a6ae" /></mesh>
    {[-4.18, 4.18].map(x => <mesh key={x} position={[x, 0.08, 0]}><boxGeometry args={[0.12, 0.24, depth]} /><meshStandardMaterial color="#a19070" /></mesh>)}
    {[-1, 1].map(side => <mesh key={side} position={[0, 0.08, side * depth / 2]}><boxGeometry args={[8.5, 0.24, 0.12]} /><meshStandardMaterial color="#a19070" /></mesh>)}
    {plots.map((zone, index) => {
      const x = [-2.65, -0.99, 2.21][index % 3]
      const z = (Math.floor(index / 3) - (rows - 1) / 2) * 2.05
      return <group key={zone.id} position={[x, 0, z]} onClick={event => { event.stopPropagation(); choose(zone.id) }}>
        <mesh position={[0, 0.035, 0]}><boxGeometry args={[1.53, 0.08, 1.7]} /><meshStandardMaterial color={zone.id === selected ? '#c4eb75' : zone.alert ? '#b38b5c' : '#6e5940'} /></mesh>
        {Array.from({ length: 5 }, (_, row) => <mesh key={row} position={[(row - 2) * 0.26, 0.13, 0]}><boxGeometry args={[0.13, 0.17 + (index % 3) * 0.04, 1.44]} /><meshStandardMaterial color={zone.alert ? '#b18c3e' : ['#3d803d', '#678f34', '#2a653c'][index % 3]} /></mesh>)}
        {zone.alert && <mesh position={[0, 0.55, 0]}><sphereGeometry args={[0.12, 12, 8]} /><meshStandardMaterial color="#f9c171" /></mesh>}
      </group>
    })}
    {[-3.65, 3.65].flatMap(x => [-1, 1].map(side => <group position={[x, 0, side * (depth / 2 - 0.5)]} key={`${x}:${side}`}><mesh position={[0, 0.25, 0]}><cylinderGeometry args={[0.055, 0.09, 0.5, 7]} /><meshStandardMaterial color="#74583b" /></mesh><mesh position={[0, 0.7, 0]}><icosahedronGeometry args={[0.37, 1]} /><meshStandardMaterial color="#3d6c3c" /></mesh></group>))}
  </Canvas>
}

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
  const [reset, setReset] = useState(0)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const farm = farms.data?.find(item => item.id === farmId) || farms.data?.[0]
  const live = zones.data?.filter(zone => zone.farm_id === farm?.id) || []
  const plots = demoMode ? demo : live.map(zone => ({ id: zone.id, name: zone.name, area: zone.area_hectares, alert: alerts.data?.some(alert => alert.zone_id === zone.id && !alert.acknowledged) }))
  const current = plots.find(plot => plot.id === selected)
  const currentAlerts = current && !demoMode ? alerts.data?.filter(alert => alert.zone_id === current.id && !alert.acknowledged) : []
  return <><PageTitle title="3D Field View" description="Rotate, zoom, and select a crop zone to inspect its records." action={token && <button className="button button-outline" onClick={() => { setShowDemo(!demoMode); setSelected(undefined) }}><Box size={17} /> {t(demoMode ? 'Show my fields' : 'Open demo farm')}</button>} />
    {!demoMode && <>{zones.error && <Notice retry={zones.refresh}>{zones.error}</Notice>}{farms.error && <Notice retry={farms.refresh}>{farms.error}</Notice>}{alerts.error && <Notice retry={alerts.refresh}>{alerts.error}</Notice>}
      {farm && <label className="standalone-label">{t('Farm')}<select value={farm.id} onChange={event => { setFarmId(Number(event.target.value)); setSelected(undefined); setReset(reset + 1) }}>{farms.data?.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}</>}
    <div className="dashboard-grid scanner-grid"><section className="panel field-panel"><header className="panel-head"><h2>{demoMode ? t('Demo farm') : farm?.name || t('Your field')}</h2>{plots.length > 0 && <button className="text-link" onClick={() => setReset(reset + 1)}><RotateCcw size={16} /> {t('Reset view')}</button>}</header>
      {plots.length ? <><div className="field-canvas"><SceneBoundary key={`${demoMode}:${reset}`}><FarmScene plots={plots} selected={selected} choose={setSelected} /></SceneBoundary></div>
        <p className="muted">{t(demoMode ? 'Demo data · Illustrative zones and layout.' : 'Illustrative layout · Zone names, areas and alerts come from your account.')}</p>
        <div className="suggestions" aria-label={t('Select zone')}>{plots.map(plot => <button aria-pressed={plot.id === selected} className="tag" key={plot.id} onClick={() => setSelected(plot.id)}>{plot.name}</button>)}</div></> :
        zones.loading || farms.loading ? <Loading /> : <Empty title="No zones to visualize" action={<button className="button button-outline" onClick={() => setShowDemo(true)}>{t('Open demo farm')}</button>} />}
    </section><section className="panel"><header className="panel-head"><h2>{t('Zone information')}</h2></header>{error && <Notice>{error}</Notice>}
      {current ? <><h3>{current.name}</h3>{current.area != null && <p>{current.area} ha</p>}<p>{t(demoMode ? 'Demo zone · No measured crop health.' : current.alert ? 'Active field alerts recorded.' : alerts.loading ? 'Checking field alerts…' : alerts.error ? 'Field alerts unavailable.' : 'No active field alerts recorded. Crop health is unassessed.')}</p>
      {currentAlerts?.map(alert => <article className="treatment-entry" key={alert.id}><span className="tag tag-warning">{alert.severity}</span><p>{alert.message}</p><button className="text-link" disabled={saving} onClick={async () => { setSaving(true); setError(''); try { await api.put(`/field/alerts/${alert.id}/acknowledgement`); alerts.refresh() } catch (reason) { setError(errorText(reason)) } finally { setSaving(false) } }}>{t('Acknowledge alert')}</button></article>)}</> : <Empty title="Select a zone" />}</section></div></>
}
