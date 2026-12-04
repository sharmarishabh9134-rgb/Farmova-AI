import { AlertTriangle, ArrowDownRight, ArrowUpRight, BadgeIndianRupee, Landmark, RefreshCw, Store, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { hostedApiConfigured, useResource } from '../api'
import type { MarketComparison } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'
import mspData from '../data/msp_historical.json'

type MspGroup = typeof mspData.groups[number]
const money = (value: number, digits = 0) => '₹' + new Intl.NumberFormat('en-IN', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(value)
const groupKey = (group: MspGroup) => group.crop_id + '::' + group.variety
const liveMarketCrops = new Set(['paddy', 'wheat', 'maize', 'soybean', 'cotton', 'groundnut', 'tur', 'moong', 'urad', 'gram', 'lentil'])
const marketingSeasons = ['Rabi', 'Kharif', 'Zaid', 'Commercial']
const zaidCrops = ['Summer moong', 'Watermelon', 'Muskmelon', 'Cucumber', 'Seasonal vegetables']
const indianStatesAndTerritories = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat', 'Haryana',
  'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur',
  'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana',
  'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Andaman and Nicobar Islands', 'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu', 'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep',
  'Puducherry',
]

export default function Market() {
  const { t } = useLanguage()
  const groups = mspData.groups as MspGroup[]
  const [season, setSeason] = useState(() => groups[0].season)
  const [selection, setSelection] = useState(() => groupKey(groups[0]))
  const seasonGroups = groups.filter(group => group.season.toLowerCase() === season.toLowerCase())
  const selectedGroup = seasonGroups.find(group => groupKey(group) === selection) || seasonGroups[0] || groups[0]
  const hasSeasonData = seasonGroups.length > 0
  const [year, setYear] = useState(selectedGroup.years.at(-1) || '')
  const [state, setState] = useState('')
  const [district, setDistrict] = useState('')
  const [market, setMarket] = useState('')
  const [zaidCrop, setZaidCrop] = useState(zaidCrops[0])
  const yearIndex = hasSeasonData ? selectedGroup.years.indexOf(year) : -1
  const selectedPrice = yearIndex >= 0 ? selectedGroup.msp[yearIndex] : null
  const isLatestMsp = hasSeasonData && year === selectedGroup.years.at(-1)
  const canFetchLive = hasSeasonData && hostedApiConfigured && isLatestMsp && liveMarketCrops.has(selectedGroup.crop_id)
  const comparisonQuery = useMemo(() => {
    const params = new URLSearchParams({
      crop: selectedGroup.crop_id,
      season: season.toLowerCase(),
      marketing_year: year,
      variety: selectedGroup.variety,
    })
    if (state) params.set('state', state)
    if (district) params.set('district', district)
    if (market) params.set('market', market)
    return params.toString()
  }, [selectedGroup, season, year, state, district, market])
  const comparison = useResource<MarketComparison>(canFetchLive ? '/market/comparison?' + comparisonQuery : null)
  const current = comparison.data?.comparison
  const report = comparison.data?.price_report
  const records = report?.records || []
  const marketHistory = market ? [...records].reverse().map(record => ({ date: record.arrival_date, price: record.modal_price })) : []
  const mspHistory = hasSeasonData ? selectedGroup.years.map((marketingYear, index) => ({
    date: marketingYear, price: selectedGroup.msp[index],
  })) : []
  const stale = current?.mandi.stale || comparison.data?.price_data_stale

  function selectGroup(nextKey: string) {
    const next = seasonGroups.find(group => groupKey(group) === nextKey)
    if (!next) return
    setSelection(nextKey)
    setSeason(next.season)
    setYear(next.years.at(-1) || '')
    setState('')
    setDistrict('')
    setMarket('')
  }

  function selectSeason(nextSeason: string) {
    setSeason(nextSeason)
    const nextGroup = groups.find(group => group.season.toLowerCase() === nextSeason.toLowerCase())
    setSelection(nextGroup ? groupKey(nextGroup) : '')
    setYear(nextGroup?.years.at(-1) || '')
    setState('')
    setDistrict('')
    setMarket('')
  }

  return <>
    <PageTitle title="Market Intelligence" description="Browse official historical MSPs and compare the latest announced rate with mandi prices when the live market service is connected." action={
      <button type="button" className="button button-dark" onClick={() => comparison.refresh()} disabled={!canFetchLive || comparison.loading}>
        <RefreshCw size={17} />{t('Refresh prices')}
      </button>
    } />
    <section className="panel market-filters" aria-label={t('Market filters')}>
      <label>Crop / variety
        {season === 'Zaid' ? <select value={zaidCrop} onChange={event => setZaidCrop(event.target.value)}>
          {zaidCrops.map(crop => <option key={crop} value={crop}>{crop}</option>)}
        </select> : <select value={hasSeasonData ? groupKey(selectedGroup) : ''} onChange={event => selectGroup(event.target.value)} disabled={!hasSeasonData}>
          {seasonGroups.map(group => <option key={groupKey(group)} value={groupKey(group)}>{group.crop} — {group.variety}</option>)}
        </select>}
      </label>
      <label>Marketing season
        <select value={season} onChange={event => selectSeason(event.target.value)}>
          {marketingSeasons.map(value => <option key={value} value={value}>{value}</option>)}
        </select>
      </label>
      <label>Marketing year
        <select value={year} onChange={event => setYear(event.target.value)} disabled={!hasSeasonData}>
          {hasSeasonData ? selectedGroup.years.map(value => <option key={value} value={value}>{value}</option>) : <option value="">No official MSP data</option>}
        </select>
      </label>
      <label>State
        <select value={state} onChange={event => { setState(event.target.value); setDistrict(''); setMarket('') }}>
          <option value="">All states</option>
          {(report?.states.length ? report.states : indianStatesAndTerritories).map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label>District
        {report?.districts.length ? <select value={district} onChange={event => { setDistrict(event.target.value); setMarket('') }}>
          <option value="">All available districts</option>
          {report.districts.map(item => <option key={item} value={item}>{item}</option>)}
        </select> : <input value={district} onChange={event => { setDistrict(event.target.value); setMarket('') }} placeholder="Enter district" aria-label="District" />}
      </label>
      <label>Mandi / market
        {report?.markets.length ? <select value={market} onChange={event => setMarket(event.target.value)}>
          <option value="">All available mandis</option>
          {report.markets.map(item => <option key={item} value={item}>{item}</option>)}
        </select> : <input value={market} onChange={event => setMarket(event.target.value)} placeholder="Enter mandi or market" aria-label="Mandi or market" />}
      </label>
    </section>
    {!hostedApiConfigured && <div className="market-connect-note"><AlertTriangle size={18} /><span>Choose a state and enter a district or mandi. These location filters are ready, but verified live mandi prices will appear after the hosted market service is connected.</span></div>}
    {!hasSeasonData ? <section className="panel zaid-market-note">
      <Empty title={`${zaidCrop} market information`} description="ICAR lists watermelon, muskmelon, cucumber, summer moong and vegetables among common Zaid crops. The government MSP dataset has no separate Zaid season, so this page will not show an MSP price for them." />
      <p><a href="https://www.icar.gov.in/sites/default/files/Circulars/India_BRICS_Agriculture_Report.pdf" target="_blank" rel="noopener noreferrer">ICAR seasonal crop calendar</a> · <a href="https://www.pib.gov.in/PressReleasePage.aspx?PRID=2294446&lang=2&reg=1" target="_blank" rel="noopener noreferrer">Government MSP coverage</a></p>
      <p className="muted">Live Zaid mandi prices require the hosted market service to be connected.</p>
    </section> : <>
    <p className="market-season"><span>MSP season and year:</span> {season} · {year} · {selectedGroup.variety}</p>

    {hostedApiConfigured && !liveMarketCrops.has(selectedGroup.crop_id) && <div className="market-connect-note"><AlertTriangle size={18} /><span>Historical MSP is available for this crop. Live mandi price matching is not enabled for this crop yet.</span></div>}
    {hostedApiConfigured && !isLatestMsp && <div className="market-connect-note"><AlertTriangle size={18} /><span>This is a historical MSP year. The page does not compare it with a current mandi price.</span></div>}
    {canFetchLive && comparison.error && <Notice retry={comparison.refresh}>{comparison.error}</Notice>}
    {canFetchLive && comparison.loading && <section className="panel"><Loading label="Loading current official mandi prices…" /></section>}

    <section className="market-dashboard" aria-live="polite">
      <article className="panel market-price-card">
        <div className="market-card-heading"><span className="market-icon"><Store size={21} /></span><span>{t('Mandi price')}</span></div>
        {current ? <>
          <strong className="market-value">{money(current.mandi.modal_price)}<small>/{t('quintal')}</small></strong>
          <div className="market-crop-line">{current.mandi.commodity}{current.mandi.variety ? ' · ' + current.mandi.variety : ''}</div>
          <div className="market-location"><b>{current.mandi.market}</b><span>{current.mandi.district}, {current.mandi.state}</span></div>
          <div className="market-detail">{t('Reported arrival date')}: {current.mandi.arrival_date}</div>
          <div className="market-detail">{t('Range')}: {current.mandi.min_price == null ? '—' : money(current.mandi.min_price)}–{current.mandi.max_price == null ? '—' : money(current.mandi.max_price)}</div>
        </> : <div className="market-missing-price"><strong>Live mandi price unavailable</strong><p>{!hostedApiConfigured ? 'Connect the hosted market service to load a verified AGMARKNET price.' : 'No matching live record is available for this selection.'}</p></div>}
      </article>
      <article className="panel market-compare-card">
        <div className="market-card-heading"><span className="market-icon"><Landmark size={21} /></span><span>{t('Official MSP')}</span></div>
        <strong className="market-value">{selectedPrice == null ? '—' : money(selectedPrice)}{selectedPrice != null && <small>/{t('quintal')}</small>}</strong>
        <div className="market-crop-line">{selectedGroup.crop} · {selectedGroup.variety}</div>
        <div className="market-crop-line">{season} · {year}</div>
        {selectedPrice != null && <div className="market-detail">Derived equivalents: {money(selectedPrice / 100, 2)}/kg · {money(selectedPrice / 2, 2)}/50 kg</div>}
        {current && <><div className="market-difference">
          {current.status === 'below' ? <ArrowDownRight size={19} /> : current.status === 'above' ? <ArrowUpRight size={19} /> : <TrendingUp size={18} />}
          {money(Math.abs(current.difference_per_quintal))} {current.status === 'at' ? t('difference') : current.status === 'below' ? t('below MSP') : t('above MSP')}
        </div><div className="market-status" role="status">{t(current.message)}</div></>}
      </article>
      {stale && <div className="market-stale" role="status"><AlertTriangle size={18} />{t('The latest market report is for an earlier arrival date; check the source for newer updates.')}</div>}
      <section className="panel market-chart">
        <div className="panel-head"><div><h2>{marketHistory.length > 1 ? t('Reported modal-price history') : 'Official MSP history'}</h2><p>{marketHistory.length > 1 ? t('Only official records returned for this selection are shown.') : 'Historical government MSP values for the selected crop and variety.'}</p></div><TrendingUp size={21} /></div>
        <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={marketHistory.length > 1 ? marketHistory : mspHistory} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <defs><linearGradient id="marketPriceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#248b58" stopOpacity={0.2} /><stop offset="95%" stopColor="#248b58" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ede5" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={22} />
          <YAxis tick={{ fontSize: 11 }} width={65} tickFormatter={value => '₹' + value} />
          <Tooltip formatter={value => [money(Number(value)), marketHistory.length > 1 ? t('Modal price') : 'MSP per quintal']} />
          <Area type="monotone" dataKey="price" stroke="#19794b" strokeWidth={2.5} fill="url(#marketPriceFill)" />
        </AreaChart></ResponsiveContainer></div>
      </section>
      <section className="market-source panel">
        <div><BadgeIndianRupee size={20} /><b>Data sources and update time</b></div>
        <p>MSP source: <a href={mspData.source_url} target="_blank" rel="noopener noreferrer">{mspData.source}</a> · Reference date {mspData.reference_date}</p>
        {report && <p><a href={report.source_url} target="_blank" rel="noopener noreferrer">{report.source}</a> · retrieved {new Date(report.retrieved_at).toLocaleString()}</p>}
        <small>Derived per-kg and 50-kg figures are calculations from the official per-quintal MSP. MSP is an announced support price, not a guaranteed sale price.</small>
      </section>
    </section>
    </>}
  </>
}

