import { BookOpen, Box, CloudSun, History, LayoutDashboard, LogOut, Map, Menu, MessageCircle, PanelLeftClose, PanelLeftOpen, ScanLine, Settings, ShieldPlus, TrendingUp, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useResource } from '../api'
import type { Profile } from '../api'
import { useAuth } from '../auth'
import { Brand } from './ui'
import { useLanguage, type Language } from '../i18n'
import { api } from '../api'

const links = [
  ['Overview', '', LayoutDashboard], ['AI Plant Scanner', 'scanner', ScanLine],
  ['My Farms', 'farms', Map], ['3D Field View', 'field', Box], ['Weather Intelligence', 'weather', CloudSun],
  ['Disease Treatment', 'treatments', ShieldPlus], ['AI Voice Assistant', 'assistant', MessageCircle],
  ['Agriculture Resources', 'resources', BookOpen],
  ['Market Intelligence', 'market', TrendingUp],
  ['Scan History', 'history', History], ['Profile', 'profile', UserRound], ['Settings', 'settings', Settings],
] as const

export default function Shell() {
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const location = useLocation()
  const { signOut, token } = useAuth()
  const profile = useResource<Profile>(token ? '/farmers/me' : null)
  const { language, setLanguage, t } = useLanguage()
  useEffect(() => { setOpen(false) }, [location.pathname])
  useEffect(() => {
    const saved = profile.data?.preferred_language?.split('-')[0]
    if (saved === 'en' || saved === 'hi' || saved === 'kn') setLanguage(saved)
  }, [profile.data?.preferred_language])
  const initials = profile.data?.display_name?.trim().slice(0, 1).toUpperCase() || 'F'
  return <div className={`app-shell ${collapsed ? 'collapsed' : ''}`} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
    {open && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'open' : ''}`} id="workspace-navigation">
      <Brand dark />
      <nav aria-label="Workspace">{links.filter(([, path]) => token || !['profile', 'settings'].includes(path)).map(([label, path, Icon]) => <NavLink className="workspace-link" title={t(label)} aria-label={t(label)} to={path ? `/app/${path}` : '/app'} end={!path} key={label}><Icon size={19} /><span>{t(label)}</span></NavLink>)}</nav>
      {token && <button disabled={loggingOut} className="workspace-link logout" title={t('Sign out')} onClick={async () => { setLoggingOut(true); try { await signOut() } catch { /* Local session has already ended. */ } }}><LogOut size={19} /><span>{loggingOut ? t('Signing out…') : t('Sign out')}</span></button>}
    </aside>
    <div className="workspace">
      <header className="workspace-header">
        <button className="icon-button sidebar-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={21} /> : <PanelLeftClose size={21} />}</button>
        <button className="icon-button mobile-menu" aria-label="Open workspace navigation" aria-expanded={open} aria-controls="workspace-navigation" onClick={() => setOpen(!open)}><Menu size={22} /></button>
        <span className="workspace-title">{t('Farmova workspace')}</span>
        <label className="workspace-language"><span className="sr-only">{t('Choose language')}</span><select aria-label={t('Choose language')} value={language} onChange={async event => {
          const value = event.target.value as Language
          setLanguage(value)
          if (token) { try { await api.patch('/farmers/me/language', { preferred_language: value }); profile.refresh() } catch { /* Keep the current device language if the profile cannot be updated. */ } }
        }}><option value="en">English</option><option value="hi">हिन्दी</option><option value="kn">ಕನ್ನಡ</option></select></label>
        {token ? <NavLink to="/app/profile" className="workspace-user"><span>{profile.data?.display_name || t('Farmer account')}</span><b>{initials}</b></NavLink> : <span className="workspace-user">{t('Guest preview')}</span>}
      </header>
      <main className="workspace-body"><Outlet /></main>
    </div>
  </div>
}
