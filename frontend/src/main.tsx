import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth'
import type { ReactNode } from 'react'
import Shell from './components/Shell'
import { Empty, Loading } from './components/ui'
import Landing from './pages/Landing'
import AuthPage from './pages/AuthPage'
import { GuestAssistant, GuestFarms, GuestHistory, GuestTreatment } from './pages/GuestTools'
import { LanguageProvider } from './i18n'
import './styles.css'

const Overview = lazy(() => import('./pages/Overview'))
const Scanner = lazy(() => import('./pages/Scanner'))
const Farms = lazy(() => import('./pages/Farms'))
const Field = lazy(() => import('./pages/Field'))
const Weather = lazy(() => import('./pages/WeatherPage'))
const Treatments = lazy(() => import('./pages/Treatments'))
const Assistant = lazy(() => import('./pages/Assistant'))
const Resources = lazy(() => import('./pages/Resources'))
const Market = lazy(() => import('./pages/Market'))
const History = lazy(() => import('./pages/History'))
const Account = lazy(() => import('./pages/Account'))

function AccountOnly({ children, guest }: { children: ReactNode; guest?: ReactNode }) {
  const { token } = useAuth()
  return token ? children : guest ?? <div className="panel"><Empty title="Account settings are unavailable in guest mode" action={<Link to="/app">Back to overview</Link>} /></div>
}

function App() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return <Suspense fallback={<div className="route-loader"><Loading label="Loading workspace…" /></div>}><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<AuthPage key="login" mode="login" />} />
    <Route path="/register" element={<AuthPage key="register" mode="register" />} />
    <Route path="/forgot-password" element={<AuthPage key="forgot" mode="forgot" />} />
    <Route path="/app" element={<Shell />}>
      <Route index element={<Overview />} /><Route path="scanner" element={<Scanner />} /><Route path="farms" element={<AccountOnly guest={<GuestFarms />}><Farms /></AccountOnly>} />
      <Route path="field" element={<Field />} /><Route path="weather" element={<Weather />} /><Route path="treatments" element={<AccountOnly guest={<GuestTreatment />}><Treatments /></AccountOnly>} />
      <Route path="assistant" element={<AccountOnly guest={<GuestAssistant />}><Assistant /></AccountOnly>} /><Route path="history" element={<AccountOnly guest={<GuestHistory />}><History /></AccountOnly>} /><Route path="history/:scanId" element={<AccountOnly guest={<GuestHistory />}><History /></AccountOnly>} />
      <Route path="resources" element={<Resources />} />
      <Route path="market" element={<Market />} />
      <Route path="profile" element={<AccountOnly><Account key="profile" /></AccountOnly>} /><Route path="settings" element={<AccountOnly><Account key="settings" settings /></AccountOnly>} />
      <Route path="*" element={<Empty title="Workspace page not found" action={<Link to="/app">Back to overview</Link>} />} />
    </Route>
    <Route path="*" element={<div className="route-loader"><Empty title="Page not found" action={<Link to="/">Back to home</Link>} /></div>} />
  </Routes></Suspense>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><AuthProvider><LanguageProvider><App /></LanguageProvider></AuthProvider></BrowserRouter></StrictMode>,
)
