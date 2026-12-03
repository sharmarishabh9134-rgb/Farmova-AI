import { ArrowUpRight, CircleAlert, Leaf, LoaderCircle, Sprout } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLanguage } from '../i18n'

export function Brand({ dark = false }: { dark?: boolean }) {
  return <Link to="/" className={`brand ${dark ? 'brand-dark' : ''}`} aria-label="Farmova AI home"><span className="brand-icon"><Leaf size={20} /></span>Farmova<span className="brand-ai">AI</span></Link>
}

export function PageTitle({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  const { t } = useLanguage()
  return <header className="page-title"><div><h1>{t(title)}</h1><p>{t(description)}</p></div>{action}</header>
}

export function Empty({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  const { t } = useLanguage()
  return <div className="empty"><span className="empty-icon"><Sprout size={22} /></span><strong>{t(title)}</strong>{description && <p>{t(description)}</p>}{action}</div>
}

export function Notice({ children, retry }: { children: ReactNode; retry?: () => void }) {
  const { t } = useLanguage()
  return <div className="notice" role="alert"><CircleAlert size={18} /><span>{typeof children === 'string' ? t(children) : children}</span>{retry && <button type="button" className="text-link" onClick={retry}>{t('Retry')}</button>}</div>
}

export function Loading({ label = 'Loading…' }: { label?: string }) {
  const { t } = useLanguage()
  return <div className="loading" role="status"><LoaderCircle size={17} className="spin" />{t(label)}</div>
}

export function ActionLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="text-link" to={to}>{children}<ArrowUpRight size={15} /></Link>
}
