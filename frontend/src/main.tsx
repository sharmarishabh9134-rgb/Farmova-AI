import { lazy, StrictMode, Suspense, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import Shell from './components/Shell'
import { Empty, Loading } from './components/ui'
import Landing from './pages/Landing'
import { LanguageProvider } from './i18n'
import './styles.css'

const Overview = lazy(() => import('./pages/Overview'))
const Scanner = lazy(() => import('./pages/Scanner'))
const Field = lazy(() => import('./pages/Field'))
const Weather = lazy(() => import('./pages/WeatherPage'))
const Treatments = lazy(() => import('./pages/Treatments'))
const Assistant = lazy(() => import('./pages/Assistant'))
const Resources = lazy(() => import('./pages/Resources'))
const Market = lazy(() => import('./pages/Market'))
const LocalTools = lazy(() => import('./pages/LocalTools'))

function App() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
  }, [pathname, hash])
  return <Suspense fallback={<div className="route-loader"><Loading label="Loading workspace…" /></div>}><Routes>
    <Route path="/" element={<Landing />} />
    <Route path="/login" element={<Navigate to="/app" replace />} />
    <Route path="/register" element={<Navigate to="/app" replace />} />
    <Route path="/forgot-password" element={<Navigate to="/app" replace />} />
    <Route path="/app" element={<Shell />}>
      <Route index element={<Overview />} /><Route path="scanner" element={<Scanner />} /><Route path="farms" element={<LocalTools mode="farms" />} />
      <Route path="field" element={<Field />} /><Route path="weather" element={<Weather />} /><Route path="treatments" element={<Treatments />} />
      <Route path="assistant" element={<Assistant />} /><Route path="history" element={<LocalTools mode="history" />} /><Route path="history/:scanId" element={<LocalTools mode="history" />} />
      <Route path="resources" element={<Resources />} />
      <Route path="market" element={<Market />} />
      <Route path="*" element={<Empty title="Workspace page not found" action={<Link to="/app">Back to overview</Link>} />} />
    </Route>
    <Route path="*" element={<div className="route-loader"><Empty title="Page not found" action={<Link to="/">Back to home</Link>} /></div>} />
  </Routes></Suspense>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode><BrowserRouter basename={import.meta.env.BASE_URL}><LanguageProvider><App /></LanguageProvider></BrowserRouter></StrictMode>,
)
