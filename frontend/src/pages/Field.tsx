import { useState } from 'react'
import { Empty, PageTitle } from '../components/ui'
import { useLanguage } from '../i18n'

const farmModelPreview = 'https://img-new.cgtrader.com/items/7796240/0622d5fe35/terrain-village-farm-fields-patch3-pbr-photogrammetry-3d-model-0622d5fe35.webp'
const farmModelPage = 'https://www.cgtrader.com/3d-models/scanned/various/terrain-village-farm-fields-patch3-pbr-photogrammetry'
const plots = ['Orchard', 'Vegetable beds', 'Cover crops', 'Greenhouse rows', 'Market garden', 'Nursery']

export default function Field() {
  const { t } = useLanguage()
  const [selected, setSelected] = useState<string>()
  const current = plots.find(plot => plot === selected)
  return <><PageTitle title="3D Field View" description="Explore an illustrative photogrammetry field and its crop zones." />
    <div className="dashboard-grid scanner-grid"><section className="panel field-panel"><header className="panel-head"><h2>{t('Demo farm')}</h2></header>
      <figure className="field-photo"><img src={farmModelPreview} alt={t('Photogrammetry preview of a village farm field')} loading="lazy" /><figcaption>{t('Photogrammetry field reference')} · <a href={farmModelPage} target="_blank" rel="noopener noreferrer">{t('View model on CGTrader')}</a></figcaption></figure>
      <p className="muted">{t('Demo data · Illustrative zones and layout.')}</p>
      <div className="suggestions" aria-label={t('Select zone')}>{plots.map(plot => <button aria-pressed={plot === selected} className="tag" key={plot} onClick={() => setSelected(plot)}>{t(plot)}</button>)}</div>
    </section><section className="panel"><header className="panel-head"><h2>{t('Zone information')}</h2></header>
      {current ? <><h3>{t(current)}</h3><p>{t('Demo zone · No measured crop health.')}</p></> : <Empty title="Select a zone" />}
    </section></div>
  </>
}
