import { ArrowLeft, ArrowRight, Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api, errorText } from '../api'
import { useAuth } from '../auth'
import { Brand, Notice } from '../components/ui'

export default function AuthPage({ mode }: { mode: 'login' | 'register' | 'forgot' }) {
  const { signIn, token } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const register = mode === 'register'
  const forgot = mode === 'forgot'
  if (token && !forgot) return <Navigate to="/app" replace />
  const from = typeof location.state?.from === 'string' && location.state.from.startsWith('/app') ? location.state.from : '/app'
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    setError('')
    if (register && values.password !== values.confirm_password) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      if (register) {
        await api.post('/auth/register', values)
        navigate('/login', { state: { from, registered: true, email: values.email } })
      } else {
        const { data } = await api.post<{ access_token: string }>('/auth/login', values)
        signIn(data.access_token)
        navigate(from, { replace: true })
      }
    } catch (reason) { setError(errorText(reason)) }
    finally { setBusy(false) }
  }
  return <main className="auth-page">
    <div className="auth-content"><Brand /><Link to="/" className="text-link"><ArrowLeft size={16} /> Back to home</Link>
      <div className="auth-form">
        <h1>{forgot ? 'Forgot password?' : register ? 'Create your account' : 'Welcome back.'}</h1>
        <p>{forgot ? 'Password recovery is currently unavailable.' : register ? 'Set up your Farmova workspace.' : 'Sign in to manage your farms and crop health.'}</p>
        {forgot ? <Link className="button button-dark" to="/login">Return to login <ArrowRight size={17} /></Link> :
          <form onSubmit={submit}>
            {location.state?.registered && !register && <p className="success-note" role="status">Account created. Sign in to continue.</p>}
            {location.state?.passwordChanged && !register && <p className="success-note" role="status">Password changed. Sign in with your new password.</p>}
            {error && <Notice>{error}</Notice>}
            {register && <label>Full name<input name="full_name" autoComplete="name" maxLength={100} required /></label>}
            <label>Email address<input name="email" type="email" autoComplete="email" defaultValue={location.state?.email || ''} required maxLength={254} /></label>
            {register && <label>Phone number<input name="phone_number" type="tel" autoComplete="tel" placeholder="+919876543210" title="Use an international number with a country code" pattern="\+[1-9][0-9]{7,14}" required /></label>}
            <label>Password<span className="password-field"><input name="password" type={visible ? 'text' : 'password'} autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 12 : 1} maxLength={72} required /><button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(!visible)}>{visible ? <EyeOff size={19} /> : <Eye size={19} />}</button></span></label>
            {register ? <><label>Confirm password<input name="confirm_password" type={visible ? 'text' : 'password'} autoComplete="new-password" required /></label><label>Preferred language<select name="preferred_language"><option value="en">English</option><option value="hi">Hindi</option><option value="kn">Kannada</option></select></label></> : <Link className="text-link" to="/forgot-password">Forgot password?</Link>}
            <button className="button button-dark" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'} <ArrowRight size={17} /></button>
            <p className="auth-switch">{register ? 'Already have an account?' : 'New to Farmova?'} <Link to={register ? '/login' : '/register'} state={{ from }}>{register ? 'Sign in' : 'Create account'}</Link></p>
          </form>}
      </div>
    </div><div className="auth-media"><span>Farmova AI</span><h2>Grow smarter.<br />Harvest better.</h2></div>
  </main>
}
