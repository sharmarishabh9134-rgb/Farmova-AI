import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { api, tokenKey } from './api'

const Auth = createContext<{ token: string | null; signIn: (token: string) => void; signOut: () => Promise<void> } | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState(() => sessionStorage.getItem(tokenKey))
  useEffect(() => {
    const expired = () => setToken(null)
    window.addEventListener('farmova:expired', expired)
    return () => window.removeEventListener('farmova:expired', expired)
  }, [])
  function signIn(value: string) { sessionStorage.setItem(tokenKey, value); setToken(value) }
  async function signOut() {
    try { await api.post('/auth/logout', undefined, { timeout: 4000 }) }
    finally { sessionStorage.removeItem(tokenKey); setToken(null) }
  }
  return <Auth.Provider value={{ token, signIn, signOut }}>{children}</Auth.Provider>
}

export function useAuth() {
  const value = useContext(Auth)
  if (!value) throw new Error('Authentication provider is missing')
  return value
}

export function Protected() {
  const { token } = useAuth()
  const location = useLocation()
  return token ? <Outlet /> : <Navigate to="/login" replace state={{ from: location.pathname }} />
}
