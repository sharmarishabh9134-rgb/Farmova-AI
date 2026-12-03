import { Box, CloudSun, History, LayoutDashboard, LogOut, Map, Menu, MessageCircle, PanelLeftClose, PanelLeftOpen, ScanLine, Settings, ShieldPlus, UserRound } from 'lucide-react'
import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { useResource } from '../api'
import type { Profile } from '../api'
import { useAuth } from '../auth'
import { Brand } from './ui'

const links = [
  ['Overview', '', LayoutDashboard], ['AI Plant Scanner', 'scanner', ScanLine],
  ['My Farms', 'farms', Map], ['3D Field View', 'field', Box], ['Weather Intelligence', 'weather', CloudSun],
  ['Disease Treatment', 'treatments', ShieldPlus], ['AI Farming Assistant', 'assistant', MessageCircle],
  ['Scan History', 'history', History], ['Profile', 'profile', UserRound], ['Settings', 'settings', Settings],
] as const

export default function Shell() {
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  const [loggingOut, setLoggingOut] = useState(false)
  const location = useLocation()
  const { signOut, token } = useAuth()
  const profile = useResource<Profile>(token ? '/farmers/me' : null)
  useEffect(() => { setOpen(false) }, [location.pathname])
  const initials = profile.data?.display_name?.trim().slice(0, 1).toUpperCase() || 'F'
  return <div className={`app-shell ${collapsed ? 'collapsed' : ''}`} onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
    {open && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <aside className={`sidebar ${open ? 'open' : ''}`} id="workspace-navigation">
      <Brand dark />
      <nav aria-label="Workspace">{links.filter(([, path]) => token || !['profile', 'settings'].includes(path)).map(([label, path, Icon]) => <NavLink className="workspace-link" title={label} aria-label={label} to={path ? `/app/${path}` : '/app'} end={!path} key={label}><Icon size={19} /><span>{label}</span></NavLink>)}</nav>
      {token && <button disabled={loggingOut} className="workspace-link logout" title="Sign out" onClick={async () => { setLoggingOut(true); try { await signOut() } catch { /* Local session has already ended. */ } }}><LogOut size={19} /><span>{loggingOut ? 'Signing out…' : 'Sign out'}</span></button>}
    </aside>
    <div className="workspace">
      <header className="workspace-header">
        <button className="icon-button sidebar-toggle" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => setCollapsed(!collapsed)}>{collapsed ? <PanelLeftOpen size={21} /> : <PanelLeftClose size={21} />}</button>
        <button className="icon-button mobile-menu" aria-label="Open workspace navigation" aria-expanded={open} aria-controls="workspace-navigation" onClick={() => setOpen(!open)}><Menu size={22} /></button>
        <span className="workspace-title">Farmova workspace</span>{token ? <NavLink to="/app/profile" className="workspace-user"><span>{profile.data?.display_name || 'Farmer account'}</span><b>{initials}</b></NavLink> : <span className="workspace-user">Guest preview</span>}
      </header>
      <main className="workspace-body"><Outlet /></main>
    </div>
  </div>
}
