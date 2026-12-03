import { useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, dateLabel, errorText, useResource } from '../api'
import type { Account as AccountRecord } from '../api'
import { useAuth } from '../auth'
import { Loading, Notice, PageTitle } from '../components/ui'

export default function Account({ settings = false }: { settings?: boolean }) {
  const account = useResource<AccountRecord>('/farmers/me/account')
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = Object.fromEntries(new FormData(form))
    if (data.new_password && data.new_password !== data.confirm_password) { setError('Passwords do not match.'); return }
    setBusy(true); setError(''); setSuccess('')
    try {
      if (data.current_password) {
        await api.put('/farmers/me/password', data)
        try { await signOut() } catch { /* Password change already revoked the token. */ }
        navigate('/login', { replace: true, state: { passwordChanged: true } })
        return
      }
      const { display_name, region, phone_number, preferred_language } = data
      if (display_name) await api.put('/farmers/me', { display_name, region: String(region || '').trim() || null })
      if (phone_number && phone_number !== account.data?.profile.phone_number) await api.patch('/farmers/me/phone', { phone_number })
      if (preferred_language && preferred_language !== account.data?.profile.preferred_language) await api.patch('/farmers/me/language', { preferred_language })
      setSuccess('Changes saved.')
    } catch (reason) { setError(errorText(reason)) } finally { setBusy(false); account.refresh() }
  }
  const profile = account.data?.profile
  return <><PageTitle title={settings ? 'Settings' : 'Profile'} description={settings ? 'Manage your language preference and account security.' : 'Manage your Farmova account and contact details.'} />
    {error && <Notice>{error}</Notice>}{success && <p className="success-note" role="status">{success}</p>}
    {account.loading ? <Loading /> : account.error ? <Notice retry={account.refresh}>{account.error}</Notice> : profile && <div className="dashboard-grid">
      <form className="panel edit-form" onSubmit={save}><h2>{settings ? 'Preferred language' : 'Personal information'}</h2>
        {!settings && <><label>Full name<input name="display_name" required maxLength={100} defaultValue={profile.display_name} /></label><label>Region<input name="region" maxLength={120} defaultValue={profile.region || ''} /></label><label>Phone number<input type="tel" name="phone_number" pattern="\+[1-9][0-9]{7,14}" defaultValue={profile.phone_number || ''} required={Boolean(profile.phone_number)} /></label></>}
        <label>Language<select name="preferred_language" defaultValue={profile.preferred_language || ''}><option value="" disabled>Select language</option>{profile.preferred_language && !['en', 'hi', 'kn'].includes(profile.preferred_language) && <option value={profile.preferred_language}>{profile.preferred_language}</option>}<option value="en">English</option><option value="hi">Hindi</option><option value="kn">Kannada</option></select></label><button className="button button-dark" disabled={busy}>Save changes</button>
      </form>
      {settings ? <form className="panel edit-form" onSubmit={save}><h2>Change password</h2><label>Current password<input type="password" name="current_password" autoComplete="current-password" required /></label><label>New password<input type="password" name="new_password" autoComplete="new-password" minLength={12} maxLength={72} required /></label><label>Confirm new password<input type="password" name="confirm_password" autoComplete="new-password" minLength={12} maxLength={72} required /></label><button className="button button-dark" disabled={busy}>Change password</button></form> :
      <div className="panel"><header className="panel-head"><h2>Account details</h2></header><dl><div><dt>Email</dt><dd>{account.data?.email}</dd></div><div><dt>Member since</dt><dd>{account.data ? dateLabel(account.data.created_at) : '—'}</dd></div></dl></div>}
    </div>}
  </>
}
