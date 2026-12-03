import { AlertTriangle, ArrowDownRight, ArrowUpRight, BadgeIndianRupee, Landmark, RefreshCw, Store, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useResource } from '../api'
import type { MarketComparison, MarketCrop } from '../api'
import { Empty, Loading, Notice, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

const money = (value: number) => '₹' + new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)

export default function Market() {
  const { t } = useLanguage()
  const crops = useResource<MarketCrop[]>('/market/crops')
  const [crop, setCrop] = useState('paddy')
  const selectedCrop = crops.data?.find(item => item.id === crop)
  const [state, setState] = useState('')
  const [district, setDistrict] = useState('')
  const [market, setMarket] = useState('')
  const comparisonQuery = useMemo(() => {
    const params = new URLSearchParams({
      crop,
      season: selectedCrop?.season.toLowerCase() || 'kharif',
      marketing_year: selectedCrop?.marketing_year || '2026-27',
    })
    if (state) params.set('state', state)
    if (district) params.set('district', district)
    if (market) params.set('market', market)
    return params.toString()
  }, [crop, selectedCrop, state, district, market])
  const comparison = useResource<MarketComparison>('/market/comparison?' + comparisonQuery)
  const current = comparison.data?.comparison
  const report = comparison.data?.price_report
  const records = report?.records || []
  const history = market ? [...records].reverse().map(record => ({ date: record.arrival_date, price: record.modal_price })) : []
  const stale = current?.mandi.stale || comparison.data?.price_data_stale
  const priceError = comparison.error
  const retry = () => comparison.refresh()

  return <>
    <PageTitle title="Market Intelligence" description="Compare official mandi prices with the Government of India MSP for the selected crop season." action={
      <button type="button" className="button button-dark" onClick={retry} disabled={comparison.loading}>
        <RefreshCw size={17} />{t('Refresh prices')}
      </button>
    } />
    <section className="panel market-filters" aria-label={t('Market filters')}>
      <label>{t('Crop')}
        <select value={crop} onChange={event => { setCrop(event.target.value); setState(''); setDistrict(''); setMarket('') }}>
          {(crops.data || []).map(item => <option value={item.id} key={item.id}>{item.name}</option>)}
        </select>
      </label>
      <label>{t('State')}
        <select value={state} onChange={event => { setState(event.target.value); setDistrict(''); setMarket('') }}>
          <option value="">{t('All available states')}</option>
          {(report?.states || []).map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label>{t('District')}
        <select value={district} onChange={event => { setDistrict(event.target.value); setMarket('') }} disabled={!state}>
          <option value="">{t('All available districts')}</option>
          {(report?.districts || []).map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
      <label>{t('Mandi / market')}
        <select value={market} onChange={event => setMarket(event.target.value)} disabled={!district}>
          <option value="">{t('All available mandis')}</option>
          {(report?.markets || []).map(item => <option key={item} value={item}>{item}</option>)}
        </select>
      </label>
    </section>
    {selectedCrop && <p className="market-season"><span>{t('MSP season')}</span> {selectedCrop.season} · {t('Marketing year')} {selectedCrop.marketing_year}</p>}
    {crops.error && <Notice retry={crops.refresh}>{crops.error}</Notice>}
    {priceError && <Notice retry={retry}>{priceError}</Notice>}
    {comparison.loading && !current && <section className="panel"><Loading label="Loading official market prices…" /></section>}
    {!priceError && !comparison.loading && !current && <section className="panel"><Empty title="No matching official mandi price is available" description="Try another crop or location. Mandi prices may not be reported every day." /></section>}
    {current && <section className="market-dashboard" aria-live="polite">
      <article className="panel market-price-card">
        <div className="market-card-heading"><span className="market-icon"><Store size={21} /></span><span>{t('Mandi price')}</span></div>
        <strong className="market-value">{money(current.mandi.modal_price)}<small>/{t('quintal')}</small></strong>
        <div className="market-crop-line">{current.mandi.commodity}{current.mandi.variety ? ' · ' + current.mandi.variety : ''}</div>
        <div className="market-location"><b>{current.mandi.market}</b><span>{current.mandi.district}, {current.mandi.state}</span></div>
        <div className="market-detail">{t('Reported arrival date')}: {current.mandi.arrival_date}</div>
        <div className="market-detail">{t('Range')}: {current.mandi.min_price == null ? '—' : money(current.mandi.min_price)}–{current.mandi.max_price == null ? '—' : money(current.mandi.max_price)}</div>
      </article>
      <article className={'panel market-compare-card status-' + current.status}>
        <div className="market-card-heading"><span className="market-icon"><Landmark size={21} /></span><span>{t('Official MSP')}</span></div>
        <strong className="market-value">{money(current.msp.price_per_quintal)}<small>/{t('quintal')}</small></strong>
        <div className="market-crop-line">{current.msp.season} · {t('Marketing year')} {current.msp.marketing_year}</div>
        <div className="market-difference">
          {current.status === 'below' ? <ArrowDownRight size={19} /> : current.status === 'above' ? <ArrowUpRight size={19} /> : <TrendingUp size={18} />}
          {money(Math.abs(current.difference_per_quintal))} {current.status === 'at' ? t('difference') : current.status === 'below' ? t('below MSP') : t('above MSP')}
        </div>
        <div className="market-status" role="status">{t(current.message)}</div>
      </article>
      {stale && <div className="market-stale" role="status"><AlertTriangle size={18} />{t('The latest market report is for an earlier arrival date; check the source for newer updates.')}</div>}
      <section className="panel market-chart">
        <div className="panel-head"><div><h2>{t('Reported modal-price history')}</h2><p>{t('Only official records returned for this selection are shown.')}</p></div><TrendingUp size={21} /></div>
        {history.length > 1 ? <div className="chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={history} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
          <defs><linearGradient id="marketPriceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#248b58" stopOpacity={0.2} /><stop offset="95%" stopColor="#248b58" stopOpacity={0} /></linearGradient></defs>
          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e6ede5" />
          <XAxis dataKey="date" tick={{ fontSize: 11 }} minTickGap={22} />
          <YAxis tick={{ fontSize: 11 }} width={65} tickFormatter={value => '₹' + value} />
          <Tooltip formatter={value => [money(Number(value)), t('Modal price')]} />
          <Area type="monotone" dataKey="price" stroke="#19794b" strokeWidth={2.5} fill="url(#marketPriceFill)" />
        </AreaChart></ResponsiveContainer></div> : <p className="market-chart-empty">{t(market ? 'A history chart will appear when the official source returns multiple records for this mandi and crop.' : 'Select a mandi to view its reported price history.')}</p>}
      </section>
      <section className="market-source panel">
        <div><BadgeIndianRupee size={20} /><b>{t('Data sources and update time')}</b></div>
        <p><a href={report?.source_url} target="_blank" rel="noopener noreferrer">{report?.source}</a> · {t('retrieved')} {new Date(report!.retrieved_at).toLocaleString()}</p>
        <p>{t('MSP source')}: <a href={current.msp.source_url} target="_blank" rel="noopener noreferrer">{current.msp.source}</a></p>
        <small>{current.disclaimer}</small>
      </section>
    </section>}
  </>
}
