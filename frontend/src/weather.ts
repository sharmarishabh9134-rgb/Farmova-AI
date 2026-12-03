import { useEffect, useState } from 'react'
import type { Weather } from './api'

export type WeatherLocation = { label: string; latitude: number; longitude: number }
type GeocodingResult = { id: number; name: string; admin1?: string; country?: string; latitude: number; longitude: number }
export type LocationMatch = WeatherLocation & { id: number }
type LiveWeather = Omit<Weather, 'hourly'> & {
  timezone: string
  hourly: Weather['hourly'] & { precipitation_probability: (number | null)[] }
}

async function getJson<T>(url: URL, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(12_000)
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout })
  if (!response.ok) throw new Error('Open-Meteo request failed')
  return response.json() as Promise<T>
}

export async function findLocations(query: string, signal?: AbortSignal): Promise<LocationMatch[]> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.search = new URLSearchParams({ name: query, count: '6', language: 'en', format: 'json' }).toString()
  const { results } = await getJson<{ results?: GeocodingResult[] }>(url, signal)
  return (results ?? []).map(({ id, name, admin1, country, latitude, longitude }) => ({
    id, label: [...new Set([name, admin1, country].filter(Boolean))].join(', '), latitude, longitude,
  }))
}

const variables = 'temperature_2m,relative_humidity_2m,rain,wind_speed_10m'

export function useLiveWeather(location: WeatherLocation | undefined) {
  const key = location ? `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}` : ''
  const [revision, setRevision] = useState(0)
  const [state, setState] = useState<{ key: string; data?: LiveWeather; error?: string; loading: boolean }>({ key: '', loading: false })
  const refresh = () => setRevision(value => value + 1)
  useEffect(() => {
    if (!key) return
    const controller = new AbortController()
    const [latitude, longitude] = key.split(',')
    const url = new URL('https://api.open-meteo.com/v1/forecast')
    url.search = new URLSearchParams({
      latitude, longitude, current: variables, hourly: `${variables},precipitation_probability`,
      timezone: 'auto', forecast_days: '3',
    }).toString()
    async function load() {
      setState(previous => ({ key, data: previous.key === key ? previous.data : undefined, loading: true }))
      try {
        const data = await getJson<LiveWeather>(url, controller.signal)
        if (!data.current || !data.hourly?.time?.length) throw new Error('Incomplete forecast')
        if (!controller.signal.aborted) setState({ key, data, loading: false })
      } catch {
        if (!controller.signal.aborted) setState(previous => ({
          key, data: previous.key === key ? previous.data : undefined, loading: false,
          error: 'Current weather could not be refreshed. Try again in a moment.',
        }))
      }
    }
    void load()
    const interval = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 10 * 60_000)
    return () => { controller.abort(); window.clearInterval(interval) }
  }, [key, revision])
  return { ...(state.key === key ? state : { data: undefined, error: undefined, loading: Boolean(key) }), refresh }
}
