import { ArrowUpRight, BookOpen, CloudSun, Leaf, Map, ScanLine, ShieldPlus, Sprout, TrendingUp } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n'

const shortcuts = [
  { Icon: ScanLine, title: 'AI Plant Scanner', detail: 'Screen a leaf photo with the configured disease model.', to: '/app/scanner' },
  { Icon: Map, title: 'My Farms', detail: 'Keep farm notes on this device.', to: '/app/farms' },
  { Icon: CloudSun, title: 'Weather Intelligence', detail: 'Check the forecast for any city or your location.', to: '/app/weather' },
  { Icon: ShieldPlus, title: 'Disease Treatment', detail: 'Browse reviewed disease guidance and safety notes.', to: '/app/treatments' },
  { Icon: Sprout, title: 'Farming Assistant', detail: 'Get quick guidance for scanning and field scouting.', to: '/app/assistant' },
  { Icon: BookOpen, title: 'Agriculture Resources', detail: 'Visit official agriculture information sources.', to: '/app/resources' },
  { Icon: TrendingUp, title: 'Market Intelligence', detail: 'Explore historical MSP and available mandi prices.', to: '/app/market' },
]

export default function Overview() {
  const { language, setLanguage, t } = useLanguage()
  function chooseKannada() {
    setLanguage('kn')
  }
  return <>
    <section className="dashboard-banner"><div><div className="overview-banner-top"><p className="eyebrow"><span className="pulse-dot" /> {t('FARM OVERVIEW')}</p><button type="button" className="tag overview-language-tag" aria-label={t('Use Kannada')} aria-pressed={language === 'kn'} onClick={chooseKannada}>ಕನ್ನಡ</button></div><h1>{t('Your farm. Your intelligence.')}<br />{t('Your future.')}</h1><p>Explore Farmova’s free farming tools. Your farm notes and scan history are saved only in this browser.</p><Link className="button button-lime" to="/app/scanner">{t('Scan a leaf')} <ArrowUpRight size={17} /></Link></div><div className="dashboard-banner-art"><Leaf size={135} strokeWidth={0.8} /></div></section>
    <section className="section-heading"><p className="eyebrow"><span className="pulse-dot" /> FARMING TOOLS</p><h2>Start with what your field needs.</h2></section>
    <div className="features-grid">{shortcuts.map(({ Icon, title, detail, to }) => <Link className="feature" to={to} key={title}><span className="feature-icon"><Icon size={22} /></span><h3>{t(title)}</h3><p>{t(detail)}</p><span className="text-link">Open tool <ArrowUpRight size={15} /></span></Link>)}</div>
  </>
}
