import { ArrowUpRight, BarChart3, BookOpen, Landmark, Store } from 'lucide-react'
import { PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

const resources = [
  {
    name: 'UPAg – Unified Portal for Agricultural Statistics',
    description: 'Explore agricultural statistics, crop area, production and yield information.',
    url: 'https://upag.gov.in/dash-reports/allindiaapy',
    Icon: BarChart3,
  },
  {
    name: 'AGMARKNET',
    description: 'Check agricultural market information, mandi prices and commodity arrivals.',
    url: 'https://agmarknet.gov.in/home',
    Icon: Store,
  },
  {
    name: 'ICAR – Indian Council of Agricultural Research',
    description: 'Explore agricultural research, crop technologies, farming practices and scientific guidance.',
    url: 'https://icar.org.in/',
    Icon: BookOpen,
  },
  {
    name: 'Ministry of Agriculture & Farmers Welfare',
    description: 'Access government agriculture schemes, official announcements, policies and farmer-related information.',
    url: 'https://agriwelfare.gov.in/',
    Icon: Landmark,
  },
]

export default function Resources() {
  const { t } = useLanguage()
  return <>
    <PageTitle title="Agriculture Resources" description="Trusted Indian agriculture information from official statistics, markets, research and government sources." />
    <div className="resource-intro"><span className="resource-intro-icon"><BookOpen size={20} /></span><p>{t('These links open external official websites. Farmova AI does not host or display their live data.')}</p></div>
    <section className="resource-grid" aria-label={t('Official agriculture websites')}>
      {resources.map(({ name, description, url, Icon }) => <article className="resource-card" key={url}>
        <div className="resource-card-top"><span className="resource-icon"><Icon size={23} /></span><span className="resource-official">{t('Official website')}</span></div>
        <h2>{t(name)}</h2>
        <p>{t(description)}</p>
        <div className="resource-domain">{new URL(url).hostname}</div>
        <a className="button button-dark resource-action" href={url} target="_blank" rel="noopener noreferrer">
          {t('Open Website')} <ArrowUpRight size={17} aria-hidden="true" />
        </a>
      </article>)}
    </section>
  </>
}
