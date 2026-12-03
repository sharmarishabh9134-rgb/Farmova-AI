import { ArrowDown, ArrowRight, ArrowUpRight, Box, CloudSun, Crosshair, Languages, Leaf, Menu, MessageCircle, ScanLine, ShieldPlus, Sprout, Upload } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { Brand } from '../components/ui'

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
  const reduceMotion = useReducedMotion()
  return <div className="landing" id="home">
    <header className="site-header"><div className="site-container header-inner">
      <Brand />
      <button type="button" className="icon-button mobile-menu" aria-expanded={menu} aria-controls="site-links" aria-label="Toggle navigation" onClick={() => setMenu(!menu)}><Menu size={23} /></button>
      <nav id="site-links" className={`site-nav ${menu ? 'open' : ''}`} aria-label="Main navigation">
        <a href="#home" onClick={() => setMenu(false)}>Home</a><a href="#features" onClick={() => setMenu(false)}>Features</a>
        <a href="#workflow" onClick={() => setMenu(false)}>How It Works</a><a href="#about" onClick={() => setMenu(false)}>About</a>
        <Link className="mobile-login" to="/login">Login</Link>
      </nav>
      <div className="header-actions"><Link to="/login" className="plain-link">Login</Link><Link to="/register" className="button button-dark button-small">Get Started <ArrowUpRight size={16} /></Link></div>
    </div></header>
    <main>
      <section className="hero site-container">
        <motion.div className="hero-copy" initial={reduceMotion ? false : { opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <p className="eyebrow"><span className="pulse-dot" /> THE FUTURE OF INTELLIGENT FARMING</p>
          <h1>Grow Smarter.<br />Detect Earlier.<br /><em>Harvest Better.</em></h1>
          <p className="hero-description">Meet your intelligent farming companion. Detect plant diseases, understand crop health, and make smarter farming decisions with AI.</p>
          <div className="hero-actions"><Link to="/app/scanner" className="button button-dark"><ScanLine size={19} /> Start Scanning <ArrowUpRight size={17} /></Link><a href="#features" className="button button-outline">Explore Farmova <ArrowDown size={16} /></a></div>
        </motion.div>
        <div className="hero-media" role="img" aria-label="Editorial leaf photograph with an illustrative scanner overlay">
          <div className="hero-shade" />
          <div className="hero-visual-top"><span><Crosshair size={15} /> LEAF SCANNER</span><span className="hero-demo">Preview</span></div>
          <div className="focus-frame"><i /><i /><i /><i /><span className="scan-beam" /></div>
          <div className="hero-scan-card"><span className="scan-symbol"><Leaf size={21} /></span><div><strong>Leaf screening</strong><small>Upload a photo to begin</small></div><ArrowUpRight size={18} /></div>
          <div className="hero-caption">PLANT HEALTH · IMAGING</div>
        </div>
      </section>
      <div className="value-strip"><div className="site-container"><span><ScanLine size={19} /> Leaf image screening</span><span><CloudSun size={20} /> Farm-level forecasts</span><span><Sprout size={21} /> Crop and field management</span></div></div>
      <section className="site-container section" id="features">
        <div className="section-heading"><p className="eyebrow"><span className="pulse-dot" /> FEATURES</p><h2>Know what’s growing.<br /><em>Know what needs attention.</em></h2><p>Crop screening, field records, and weather in one workspace.</p></div>
        <div className="features-grid">{features.map(({ icon: Icon, title, body }) => <article className="feature" key={title}><span className="feature-icon"><Icon size={22} strokeWidth={1.7} /></span><h3>{title}</h3><p>{body}</p></article>)}</div>
      </section>
      <section className="workflow" id="workflow"><div className="site-container section"><div className="section-heading"><p className="eyebrow"><span className="pulse-dot" /> HOW IT WORKS</p><h2>From leaf photo to<br /><em>the next step.</em></h2></div>
        <div className="workflow-grid">{[{ Icon: Upload, title: 'Upload Leaf', text: 'Choose a clear JPEG or PNG.' }, { Icon: ScanLine, title: 'AI Analysis', text: 'Farmova validates and screens the image.' }, { Icon: Crosshair, title: 'Disease Detection', text: 'Review the result or uncertainty warning.' }, { Icon: ShieldPlus, title: 'Treatment Guidance', text: 'Open available catalog entries.' }].map(({ Icon, title, text }) => <div key={title}><Icon size={23} /><h3>{title}</h3><p>{text}</p></div>)}</div>
        <Link className="button button-lime" to="/app/scanner">Start Scanning <ArrowRight size={17} /></Link>
      </div></section>
    </main>
    <footer id="about" className="site-footer"><div className="site-container"><Brand /><p>Smart plant disease detection and farming assistance.<br />Built by <strong>Team Night Coders</strong>.</p><a href="#home" className="text-link">Back to top <ArrowUpRight size={15} /></a></div></footer>
  </div>
}
