import { CloudRain, CloudSun, Droplets, LocateFixed, RefreshCw, Search, ThermometerSun, Wind } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useResource } from '../api'
import type { Farm } from '../api'
import { useAuth } from '../auth'
import { ActionLink, Empty, Loading, Notice, PageTitle } from '../components/ui'
import { findLocations, useLiveWeather } from '../weather'
import type { LocationMatch, WeatherLocation } from '../weather'
import { useLanguage } from '../i18n'

export default function WeatherPage() {
  const { t } = useLanguage()
  const { token } = useAuth()
  const farms = useResource<Farm[]>(token ? '/farms' : null)
  const [location, setLocation] = useState<WeatherLocation>()
  const [selectedFarm, setSelectedFarm] = useState('')
  const [query, setQuery] = useState('')
  const [matches, setMatches] = useState<LocationMatch[]>([])
  const [locationError, setLocationError] = useState('')
  const [searchError, setSearchError] = useState('')
  const [locating, setLocating] = useState(false)
  const [searching, setSearching] = useState(false)
  const searchRequest = useRef<AbortController | null>(null)
  const locationRequest = useRef(0)
  const mounted = useRef(false)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false; searchRequest.current?.abort() }
  }, [])
  const report = useLiveWeather(location)

  function choose(value: WeatherLocation) {
    locationRequest.current += 1
    setLocating(false)
    setLocation(value)
    setLocationError('')
  }

  function locate() {
    setLocationError('')
    if (!navigator.geolocation) { setLocationError(t('Location is unavailable in this browser. Search for a city instead.')); return }
    const request = ++locationRequest.current
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!mounted.current || request !== locationRequest.current) return
        setLocating(false); setSelectedFarm('')
        choose({ label: 'Current location', latitude: coords.latitude, longitude: coords.longitude })
      },
      failure => {
        if (!mounted.current || request !== locationRequest.current) return
        setLocating(false)
        setLocationError(t(failure.code === 1 ? 'Location permission was denied. Search for a city instead.' : 'Your location could not be determined. Search for a city or try again.'))
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    )
  }

  async function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (query.trim().length < 2) return
    searchRequest.current?.abort()
    const controller = new AbortController()
    searchRequest.current = controller
    setSearching(true); setMatches([]); setSearchError('')
    try {
      const matches = await findLocations(query.trim(), controller.signal)
      if (controller.signal.aborted) return
      setMatches(matches)
      if (!matches.length) setSearchError(t('No matching city found. Try a nearby city or a different spelling.'))
    } catch {
      if (!controller.signal.aborted) setSearchError(t('City search is temporarily unavailable. Try again or use your current location.'))
    } finally {
      if (!controller.signal.aborted) setSearching(false)
    }
  }

  const current = report.data?.current
  const hourly = report.data?.hourly
  const units = report.data?.current_units
  const chart = hourly?.time.map((time, index) => ({
    time, temperature: hourly.temperature_2m[index], humidity: hourly.relative_humidity_2m[index],
    rain: hourly.rain[index], wind: hourly.wind_speed_10m[index], precipitation: hourly.precipitation_probability?.[index],
  }))
  const upcoming = chart?.filter(point => point.time >= (current?.time || '')).slice(0, 6)
  const metrics = current ? [
    { Icon: ThermometerSun, label: 'Temperature', value: current.temperature_2m, unit: units?.temperature_2m },
    { Icon: Droplets, label: 'Humidity', value: current.relative_humidity_2m, unit: units?.relative_humidity_2m },
    { Icon: CloudRain, label: 'Rainfall', value: current.rain, unit: units?.rain },
    { Icon: Wind, label: 'Wind speed', value: current.wind_speed_10m, unit: units?.wind_speed_10m },
  ] : []

  return <>
    <PageTitle title="Weather Intelligence" description="Current conditions and a three-day forecast for your location." action={
      <button type="button" className="button button-dark" onClick={locate} disabled={locating}><LocateFixed size={18} />{locating ? t('Finding your location…') : t('Use my location')}</button>
    } />
    <section className="panel">
      <form className="chat-compose" onSubmit={search}>
        <label className="search-field"><Search size={18} /><input aria-label={t('City name')} placeholder={t('Search for a city')} value={query} onChange={event => setQuery(event.target.value)} required minLength={2} maxLength={120} /></label>
        <button className="button button-outline" disabled={searching || query.trim().length < 2}>{searching ? t('Searching…') : t('Search')}</button>
      </form>
      {locationError && <Notice>{locationError}</Notice>}
      {searchError && <Notice>{searchError}</Notice>}
      {!!matches.length && <div className="choice-list" aria-label={t('City search results')}>{matches.map(match => <button key={match.id} onClick={() => {
        setSelectedFarm(''); choose(match); setQuery(match.label); setMatches([])
      }}>{match.label}</button>)}</div>}
      {!!farms.data?.length && <label className="standalone-label">{t('Saved farm')}<select value={selectedFarm} onChange={event => {
        const farm = farms.data?.find(item => String(item.id) === event.target.value)
        if (farm) { setSelectedFarm(String(farm.id)); choose({ label: farm.name, latitude: farm.latitude, longitude: farm.longitude }) }
      }}><option value="" disabled>{t('Select a farm')}</option>{farms.data.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>}
    </section>
    {!location && <section className="panel"><Empty title="Choose a location" description="Use your device location or search for a city to see its weather." /></section>}
    {location && <section className="panel"><header className="panel-head"><div><h2>{location.label}</h2><p className="muted">{current && report.data ? `${t('Conditions at')} ${current.time.replace('T', ' ')} · ${report.data.timezone}` : t('Waiting for the latest conditions')}</p></div>
      <button type="button" className="text-link" disabled={report.loading} onClick={report.refresh}><RefreshCw size={16} /> {t('Refresh')}</button></header>
      {report.error && <Notice retry={report.refresh}>{report.error}{current && ` ${t('Showing the last available forecast.')}`}</Notice>}
      {report.loading && !current && <Loading label="Fetching weather…" />}
    </section>}
    {current && <>
      <div className="metrics-grid">{metrics.map(({ Icon, label, value, unit }) => <article className="panel metric" key={label}><Icon size={20} /><p>{t(label)}</p><strong>{value ?? '—'} {value != null && unit}</strong></article>)}</div>
      <section className="panel"><header className="panel-head"><h2>{t('Hourly temperature forecast')}</h2><CloudSun size={20} /></header><div className="chart"><ResponsiveContainer><LineChart data={chart}><CartesianGrid strokeDasharray="3 4" vertical={false} /><XAxis dataKey="time" tickFormatter={(time: string) => String(time).slice(5, 10)} minTickGap={42} /><YAxis width={44} unit={report.data?.hourly_units.temperature_2m} /><Tooltip labelFormatter={time => String(time).replace('T', ' ')} /><Line type="monotone" dataKey="temperature" stroke="#218b50" strokeWidth={2.5} dot={false} /></LineChart></ResponsiveContainer></div></section>
      {!!upcoming?.length && <section className="panel"><header className="panel-head"><h2>{t('Upcoming conditions')}</h2></header><div className="table-scroll"><table><thead><tr><th>{t('Local time')}</th><th>{t('Temperature')}</th><th>{t('Humidity')}</th><th>{t('Precipitation chance')}</th><th>{t('Rainfall')}</th><th>{t('Wind')}</th></tr></thead><tbody>{upcoming.map((point, index) => <tr key={`${point.time}:${index}`}><td>{point.time.replace('T', ' ').slice(5, 16)}</td><td>{point.temperature == null ? '—' : `${point.temperature} ${report.data?.hourly_units.temperature_2m ?? ''}`}</td><td>{point.humidity == null ? '—' : `${point.humidity}%`}</td><td>{point.precipitation == null ? '—' : `${point.precipitation}%`}</td><td>{point.rain == null ? '—' : `${point.rain} ${report.data?.hourly_units.rain ?? ''}`}</td><td>{point.wind == null ? '—' : `${point.wind} ${report.data?.hourly_units.wind_speed_10m ?? ''}`}</td></tr>)}</tbody></table></div></section>}
      {token && <section className="panel"><ActionLink to="/app/field">{t('View recorded field alerts')}</ActionLink></section>}
    </>}
    <p className="muted">{t('Weather data by')} <a href="https://open-meteo.com/" className="text-link">Open-Meteo</a>. {t('Coordinates are sent to Open-Meteo to retrieve the forecast. Conditions refresh every 10 minutes while this page is open and visible.')}</p>
  </>
}
