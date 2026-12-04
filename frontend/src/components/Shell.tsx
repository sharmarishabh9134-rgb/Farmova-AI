import { BookOpen, Box, CloudSun, History, LayoutDashboard, Map, Menu, PanelLeftClose, PanelLeftOpen, ScanLine, ShieldPlus, TrendingUp } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { Brand } from './ui'
import { useLanguage } from '../i18n'
import type { Language } from '../i18n'

const links = [
  ['Overview', '', LayoutDashboard], ['AI Plant Scanner', 'scanner', ScanLine],
  ['My Farms', 'farms', Map], ['3D Field View', 'field', Box], ['Weather Intelligence', 'weather', CloudSun],
  ['Disease Treatment', 'treatments', ShieldPlus],
  ['Agriculture Resources', 'resources', BookOpen],
  ['Market Intelligence', 'market', TrendingUp],
  ['Scan History', 'history', History],
] as const

export default function Shell() {
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  const location = useLocation()
  const { language, setLanguage, t } = useLanguage()
  useEffect(() => { setOpen(false) }, [location.pathname])
  return <div className={`app-shell ${collapsed ? 'collapsed' : ''}`} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
    {open && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'open' : ''}`} id="workspace-navigation">
      <Brand dark />
      <nav aria-label="Workspace">{links.map(([label, path, Icon]) => <NavLink className="workspace-link" title={t(label)} aria-label={t(label)} to={path ? `/app/${path}` : '/app'} end={!path} key={label}><Icon size={19} /><span>{t(label)}</span></NavLink>)}</nav>
    </aside>
    <div className="workspace">
      <header className="workspace-header">
        <button className="icon-button sidebar-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={21} /> : <PanelLeftClose size={21} />}</button>
        <button className="icon-button mobile-menu" aria-label="Open workspace navigation" aria-expanded={open} aria-controls="workspace-navigation" onClick={() => setOpen(!open)}><Menu size={22} /></button>
        <span className="workspace-title">{t('Farmova workspace')}</span>
        <label className="workspace-language"><span className="sr-only">{t('Choose language')}</span><select aria-label={t('Choose language')} value={language} onChange={event => setLanguage(event.target.value as Language)}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option><option value="ta">தமிழ்</option><option value="te">తెలుగు</option></select></label>
      </header>
      <main className="workspace-body"><Outlet /></main>
    </div>
  </div>
}

