import { ArrowUpRight, CloudSun, Leaf, Map, ScanLine, ShieldAlert, Sprout } from 'lucide-react'
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, dateLabel, diseaseName, isHealthy, useResource, weatherPath } from '../api'
import type { Alert, Farm, Scan, Weather } from '../api'
import { useAuth } from '../auth'
import { ActionLink, Empty, Loading, Notice } from '../components/ui'
import { useLanguage } from '../i18n'

export default function Overview() {
  const { token } = useAuth()
  const { language, setLanguage, t } = useLanguage()
  const [savingLanguage, setSavingLanguage] = useState(false)
  const scans = useResource<Scan[]>(token ? '/detection/history?limit=100' : null)
  const farms = useResource<Farm[]>(token ? '/farms' : null)
  const alerts = useResource<Alert[]>(token ? '/field/alerts' : null)
  const farm = farms.data?.[0]
  const weather = useResource<Weather>(farm ? weatherPath(farm) : null)
  const classified = scans.data?.filter(scan => scan.success && !scan.uncertain && scan.predicted_disease) ?? []
  const healthy = classified.filter(isHealthy).length
  const affected = classified.length - healthy
  const alertCount = alerts.data?.filter(alert => !alert.acknowledged).length
  const metrics = [
    [ScanLine, 'Total scans', scans.data?.length === 100 ? '100+' : scans.data?.length],
    [Sprout, 'Healthy plants', scans.data ? healthy : undefined], [ShieldAlert, 'Diseases detected', scans.data ? affected : undefined],
    [CloudSun, 'Weather risk', alertCount ? 'Review alerts' : 'Not assessed'],
  ] as const
  async function chooseKannada() {
    setLanguage('kn')
    if (!token) return
    setSavingLanguage(true)
    try { await api.patch('/farmers/me/language', { preferred_language: 'kn' }) }
    catch { /* The device language remains set even if the profile cannot be updated. */ }
    finally { setSavingLanguage(false) }
  }
  return <>
    <section className="dashboard-banner"><div><div className="overview-banner-top"><p className="eyebrow"><span className="pulse-dot" /> {t('FARM OVERVIEW')}</p><button type="button" className="tag overview-language-tag" aria-label={t('Use Kannada')} aria-pressed={language === 'kn'} disabled={savingLanguage} onClick={chooseKannada}>ಕನ್ನಡ</button></div><h1>{t('Your farm. Your intelligence.')}<br />{t('Your future.')}</h1><p>{t('Review leaf screenings, field alerts and conditions across your farms.')}</p><Link className="button button-lime" to="/app/scanner">{t('Scan a leaf')} <ArrowUpRight size={17} /></Link></div><div className="dashboard-banner-art"><Leaf size={135} strokeWidth={0.8} /></div></section>
    {!token && <section className="panel"><header className="panel-head"><h2>{t('Explore Farmova')}</h2></header><p>{t('Preview a leaf image in the scanner or explore the 3D demo. Private farm data is unavailable in guest mode.')}</p><ActionLink to="/app/field">{t('Open 3D field demo')}</ActionLink></section>}
    {scans.error && <Notice retry={scans.refresh}>{scans.error}</Notice>}
    <div className="metrics-grid">{metrics.map(([Icon, title, value]) => <article className="panel metric" key={title}><Icon size={19} /><p>{t(title)}</p><strong>{typeof value === 'string' ? t(value) : value ?? '—'}</strong></article>)}</div>
    {scans.data?.length === 100 && <p className="muted">{t('Crop health counts reflect the 100 most recent scans.')}</p>}
    <div className="dashboard-grid">
      <section className="panel"><header className="panel-head"><h2>{t('Crop health overview')}</h2><Leaf size={20} /></header>
        {scans.loading ? <Loading /> : classified.length ? <><div className="chart chart-small"><ResponsiveContainer><PieChart><Pie data={[{ name: t('Healthy'), value: healthy }, { name: t('Disease detected'), value: affected }]} dataKey="value" innerRadius="57%" outerRadius="82%" paddingAngle={3}><Cell fill="#218b50" /><Cell fill="#dfad64" /></Pie><Tooltip /></PieChart></ResponsiveContainer></div><div className="chart-key">{t('Healthy')} <strong>{healthy}</strong> · {t('Disease detected')} <strong>{affected}</strong></div></> : <Empty title="No crop health results yet" description="Your saved scans will appear here." action={<ActionLink to="/app/scanner">{t('Open scanner')}</ActionLink>} />}
      </section>
      <section className="panel"><header className="panel-head"><h2>{t('Recent scans')}</h2><ActionLink to="/app/history">{t('View history')}</ActionLink></header>
        {scans.loading ? <Loading /> : scans.data?.length ? <ul className="record-list">{scans.data.slice(0, 5).map(scan => <li key={scan.scan_id}><span><strong>{diseaseName(scan.predicted_disease)}</strong><small>{scan.crop_name || t('Crop unspecified')}</small></span><time>{dateLabel(scan.timestamp)}</time></li>)}</ul> : <Empty title="No recent scans" />}
      </section>
      <section className="panel"><header className="panel-head"><h2>{t('Farm forecast')}</h2><ActionLink to="/app/weather">{t('View weather')}</ActionLink></header>
        {weather.loading ? <Loading /> : weather.error ? <Notice retry={weather.refresh}>{weather.error}</Notice> : weather.data && farm ? <div className="weather-summary"><CloudSun size={44} /><strong>{weather.data.current.temperature_2m}{weather.data.current_units.temperature_2m}</strong><p>{farm.name} · {t('Current conditions')}</p></div> : <Empty title="No forecast to show" description="Add a farm with coordinates to see its forecast." />}
      </section>
      <section className="panel"><header className="panel-head"><h2>{t('Disease risk alerts')}</h2><ActionLink to="/app/field">{t('View field')}</ActionLink></header>
        {alerts.error ? <Notice retry={alerts.refresh}>{alerts.error}</Notice> : alerts.loading ? <Loading /> : alertCount ? <ul className="record-list">{alerts.data?.filter(item => !item.acknowledged).slice(0, 4).map(alert => <li key={alert.id}><strong>{alert.message}</strong><span className="tag">{alert.severity}</span></li>)}</ul> : <Empty title="No active field alerts" description="Available alerts appear when logged for your zones." />}
      </section>
      <section className="panel"><header className="panel-head"><h2>{t('Farm activity')}</h2><Map size={20} /></header>{farms.error ? <Notice retry={farms.refresh}>{farms.error}</Notice> : farms.loading ? <Loading /> : farms.data?.length ? <ul className="record-list">{[...farms.data].sort((a, b) => Date.parse(b.updated_at) - Date.parse(a.updated_at)).slice(0, 4).map(item => <li key={item.id}><strong>{item.name}</strong><time>{t('Updated')} {dateLabel(item.updated_at)}</time></li>)}</ul> : <Empty title="No farms added" />}</section>
      <section className="panel"><header className="panel-head"><h2>{t('Quick actions')}</h2></header><div className="quick-actions"><Link to="/app/scanner"><ScanLine size={20} /> {t('Scan a leaf')} <ArrowUpRight size={16} /></Link><Link to="/app/farms"><Map size={20} /> {t('Manage farms')} <ArrowUpRight size={16} /></Link><Link to="/app/assistant"><Sprout size={20} /> {t('Ask the assistant')} <ArrowUpRight size={16} /></Link></div></section>
    </div>
  </>
}
