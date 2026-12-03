import { ArrowDown, ArrowRight, ArrowUpRight, Box, CloudSun, Crosshair, Languages, Leaf, Menu, MessageCircle, ScanLine, ShieldPlus, Sprout, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Brand } from '../components/ui'
import { useLanguage, type Language } from '../i18n'

const features = [
  { icon: ScanLine, title: 'AI plant disease detection', body: 'Screen a leaf photo for supported diseases and review the model’s confidence.' },
  { icon: ShieldPlus, title: 'Smart treatment guidance', body: 'Find curated treatment information for diseases in the Farmova catalog.' },
  { icon: CloudSun, title: 'Weather-based risk alerts', body: 'Track the forecast for your farm and review field alerts when they are available.' },
  { icon: MessageCircle, title: 'AI farming assistant', body: 'Look up crop disease guidance and keep your conversations in one place.' },
  { icon: Box, title: 'Interactive 3D field view', body: 'Explore an isometric farm and inspect the zones connected to your account.' },
  { icon: Languages, title: 'Multilingual preferences', body: 'Set English, Hindi, or Kannada as your preferred language.' },
]

export default function Landing() {
  const [menu, setMenu] = useState(false)
  const { language, setLanguage, t } = useLanguage()
  const reduceMotion = useReducedMotion()
  return <div className="landing" id="home">
    <header className="site-header"><div className="site-container header-inner">
      <Brand />
      <button type="button" className="icon-button mobile-menu" aria-expanded={menu} aria-controls="site-links" aria-label="Toggle navigation" onClick={() => setMenu(!menu)}><Menu size={23} /></button>
      <nav id="site-links" className={`site-nav ${menu ? 'open' : ''}`} aria-label="Main navigation">
        <a href="#home" onClick={() => setMenu(false)}>{t('Home')}</a><a href="#features" onClick={() => setMenu(false)}>{t('Features')}</a>
        <a href="#workflow" onClick={() => setMenu(false)}>{t('How It Works')}</a><a href="#about" onClick={() => setMenu(false)}>{t('About')}</a>
      </nav>
      <div className="header-actions"><label className="workspace-language"><span className="sr-only">{t('Choose language')}</span><select aria-label={t('Choose language')} value={language} onChange={event => setLanguage(event.target.value as Language)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select></label><Link to="/app" className="button button-dark button-small">{t('Get Started')} <ArrowUpRight size={16} /></Link></div>
    </div></header>
    <main>
      <section className="hero site-container">
        <motion.div className="hero-copy" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <p className="eyebrow"><span className="pulse-dot" /> {t('THE FUTURE OF INTELLIGENT FARMING')}</p>
          <h1>{t('Grow Smarter.')}<br />{t('Detect Earlier.')}<br /><em>{t('Harvest Better.')}</em></h1>
          <p className="hero-description">{t('Meet your intelligent farming companion. Detect plant diseases, understand crop health, and make smarter farming decisions with AI.')}</p>
          <div className="hero-actions"><Link to="/app/scanner" className="button button-dark"><ScanLine size={19} /> {t('Start Scanning')} <ArrowUpRight size={17} /></Link><a href="#features" className="button button-outline">{t('Explore Farmova')} <ArrowDown size={16} /></a></div>
        </motion.div>
        <div className="hero-media" role="img" aria-label="Editorial leaf photograph with an illustrative scanner overlay">
          <div className="hero-shade" />
          <div className="hero-visual-top"><span><Crosshair size={15} /> {t('LEAF SCANNER')}</span><span className="hero-demo">{t('Preview')}</span></div>
          <div className="focus-frame"><i /><i /><i /><i /><span className="scan-beam" /></div>
          <div className="hero-scan-card"><span className="scan-symbol"><Leaf size={21} /></span><div><strong>{t('Leaf screening')}</strong><small>{t('Upload a photo to begin')}</small></div><ArrowUpRight size={18} /></div>
          <div className="hero-caption">{t('PLANT HEALTH · IMAGING')}</div>
        </div>
      </section>
      <div className="value-strip"><div className="site-container"><span><ScanLine size={19} /> {t('Leaf image screening')}</span><span><CloudSun size={20} /> {t('Farm-level forecasts')}</span><span><Sprout size={21} /> {t('Crop and field management')}</span></div></div>
      <section className="site-container section" id="features">
        <div className="section-heading"><p className="eyebrow"><span className="pulse-dot" /> {t('FEATURES')}</p><h2>{t('Know what’s growing.')}<br /><em>{t('Know what needs attention.')}</em></h2><p>{t('Crop screening, field records, and weather in one workspace.')}</p></div>
        <div className="features-grid">{features.map(({ icon: Icon, title, body }) => <article className="feature" key={title}><span className="feature-icon"><Icon size={22} strokeWidth={1.7} /></span><h3>{t(title)}</h3><p>{t(body)}</p></article>)}</div>
      </section>
      <section className="workflow" id="workflow"><div className="site-container section"><div className="section-heading"><p className="eyebrow"><span className="pulse-dot" /> {t('HOW IT WORKS')}</p><h2>{t('From leaf photo to')}<br /><em>{t('the next step.')}</em></h2></div>
        <div className="workflow-grid">{[{ Icon: Upload, title: 'Upload Leaf', text: 'Choose a clear JPEG or PNG.' }, { Icon: ScanLine, title: 'AI Analysis', text: 'Farmova validates and screens the image.' }, { Icon: Crosshair, title: 'Disease Detection', text: 'Review the result or uncertainty warning.' }, { Icon: ShieldPlus, title: 'Treatment Guidance', text: 'Open available catalog entries.' }].map(({ Icon, title, text }) => <div key={title}><Icon size={23} /><h3>{t(title)}</h3><p>{t(text)}</p></div>)}</div>
        <Link className="button button-lime" to="/app/scanner">{t('Start Scanning')} <ArrowRight size={17} /></Link>
      </div></section>
    </main>
    <footer id="about" className="site-footer"><div className="site-container"><Brand /><p>{t('Smart plant disease detection and farming assistance.')}<br />{t('Built by')} <strong>{t('Team Night Coders')}</strong>.</p><a href="#home" className="text-link">{t('Back to top')} <ArrowUpRight size={15} /></a></div></footer>
  </div>
}
