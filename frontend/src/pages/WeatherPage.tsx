import { CloudRain, CloudSun, Droplets, ThermometerSun, Wind } from 'lucide-react'
import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useResource, weatherPath } from '../api'
import type { Farm, Weather } from '../api'
import { ActionLink, Empty, Loading, Notice, PageTitle } from '../components/ui'

export default function WeatherPage() {
  const farms = useResource<Farm[]>('/farms')
  const [selected, setSelected] = useState('')
  const farm = farms.data?.find(item => String(item.id) === selected) || farms.data?.[0]
  const report = useResource<Weather>(farm ? weatherPath(farm) : null)
  const current = report.data?.current
  const hourly = report.data?.hourly
  const units = report.data?.current_units
  const chart = hourly?.time.map((time, index) => ({ time, temperature: hourly.temperature_2m[index], humidity: hourly.relative_humidity_2m[index], rain: hourly.rain[index], wind: hourly.wind_speed_10m[index] }))
  const upcoming = chart?.filter(point => point.time >= (current?.time || '')).slice(0, 6)
  const metrics = current ? [
    { Icon: ThermometerSun, label: 'Temperature', value: current.temperature_2m, unit: units?.temperature_2m },
    { Icon: Droplets, label: 'Humidity', value: current.relative_humidity_2m, unit: units?.relative_humidity_2m },
    { Icon: CloudRain, label: 'Rainfall', value: current.rain, unit: units?.rain },
    { Icon: Wind, label: 'Wind speed', value: current.wind_speed_10m, unit: units?.wind_speed_10m },
  ] : []
  return <><PageTitle title="Weather Intelligence" description="Current conditions and a three-day hourly forecast from Open-Meteo." />
    {farms.loading ? <Loading /> : farms.error ? <Notice retry={farms.refresh}>{farms.error}</Notice> : !farm ? <div className="panel"><Empty title="Add a farm to see its forecast" action={<ActionLink to="/app/farms">Manage farms</ActionLink>} /></div> :
      <><label className="standalone-label">Farm<select value={farm.id} onChange={event => setSelected(event.target.value)}>{farms.data?.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
      {report.loading ? <Loading label="Fetching forecast…" /> : report.error ? <Notice retry={report.refresh}>{report.error}</Notice> : current && <>
        <div className="metrics-grid">{metrics.map(({ Icon, label, value, unit }) => <article className="panel metric" key={label}><Icon size={20} /><p>{label}</p><strong>{value} {unit}</strong></article>)}</div>
        <section className="panel"><header className="panel-head"><h2>Hourly temperature forecast</h2><CloudSun size={20} /></header><div className="chart"><ResponsiveContainer><LineChart data={chart}><CartesianGrid strokeDasharray="3 4" vertical={false} /><XAxis dataKey="time" tickFormatter={(time: string) => String(time).slice(5, 10)} minTickGap={42} /><YAxis width={44} unit={report.data?.hourly_units.temperature_2m} /><Tooltip labelFormatter={time => String(time).replace('T', ' ') + ' UTC'} /><Line type="monotone" dataKey="temperature" stroke="#218b50" strokeWidth={2.5} dot={false} /></LineChart></ResponsiveContainer></div></section>
        {upcoming && upcoming.length > 0 && <section className="panel"><header className="panel-head"><h2>Upcoming conditions</h2></header><div className="table-scroll"><table><thead><tr><th>Time (UTC)</th><th>Temperature ({report.data?.hourly_units.temperature_2m})</th><th>Humidity ({report.data?.hourly_units.relative_humidity_2m})</th><th>Rain ({report.data?.hourly_units.rain})</th><th>Wind ({report.data?.hourly_units.wind_speed_10m})</th></tr></thead><tbody>{upcoming.map(point => <tr key={point.time}><td>{point.time.replace('T', ' ').slice(5, 16)}</td><td>{point.temperature ?? '—'}</td><td>{point.humidity ?? '—'}</td><td>{point.rain ?? '—'}</td><td>{point.wind ?? '—'}</td></tr>)}</tbody></table></div></section>}
        <section className="panel"><header className="panel-head"><h2>Agricultural risk</h2></header><p>Rainfall probability and calculated weather risk are unavailable from this endpoint.</p><ActionLink to="/app/field">View recorded field alerts</ActionLink></section>
      </>}</>}
  </>
}
