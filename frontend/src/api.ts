import axios, { AxiosError } from 'axios'
import { useCallback, useEffect, useState } from 'react'

const missingHostedApi = import.meta.env.VITE_GITHUB_PAGES === 'true' && !import.meta.env.VITE_API_BASE_URL
export const hostedApiConfigured = !missingHostedApi

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000/api/v1',
  timeout: 20_000,
})
export const tokenKey = 'farmova.access'
api.interceptors.request.use(config => {
  if (missingHostedApi) throw new AxiosError('The hosted Farmova API has not been configured.', 'FARMOVA_API_UNCONFIGURED')
  const token = sessionStorage.getItem(tokenKey)
  if (token) config.headers.set('Authorization', `Bearer ${token}`)
  return config
})
api.interceptors.response.use(undefined, (error: unknown) => {
  const activeToken = sessionStorage.getItem(tokenKey)
  if (axios.isAxiosError(error) && error.response?.status === 401 &&
      !error.config?.url?.startsWith('/auth/') &&
      activeToken && error.config?.headers.get('Authorization') === `Bearer ${activeToken}`) {
    sessionStorage.removeItem(tokenKey)
    window.dispatchEvent(new Event('farmova:expired'))
  }
  return Promise.reject(error)
})

export function errorText(error: unknown) {
  if (!axios.isAxiosError(error)) return 'Something went wrong. Please try again.'
  if (error.code === 'FARMOVA_API_UNCONFIGURED') return error.message
  if (!error.response) return 'Farmova’s backend could not be reached. Check your connection and try again.'
  const detail: unknown = error.response.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map(item => String(item.msg ?? 'Invalid input')).join('. ')
  if (detail && typeof detail === 'object' && 'code' in detail) {
    if (detail.code === 'model_not_ready') return 'The leaf classifier is unavailable. A trained model must be configured before scanning.'
    if (detail.code === 'ai_not_configured' && 'message' in detail && typeof detail.message === 'string') return detail.message
  }
  return 'The service could not complete this request. Please try again.'
}

export function useResource<T>(path: string | null) {
  const [state, setState] = useState<{ path: string | null; data?: T; error?: string; loading: boolean }>({ path, loading: Boolean(path) })
  const [revision, setRevision] = useState(0)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => {
    if (!path) { setState({ path, loading: false }); return }
    const controller = new AbortController()
    setState({ path, loading: true })
    api.get<T>(path, { signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setState({ path, data, loading: false }) })
      .catch(error => { if (!controller.signal.aborted) setState({ path, error: errorText(error), loading: false }) })
    return () => controller.abort()
  }, [path, revision])
  return { ...(state.path === path ? state : { data: undefined, error: undefined, loading: Boolean(path) }), refresh }
}

export type Profile = { id: number; full_name: string; display_name: string; region: string | null; phone_number: string | null; preferred_language: string | null }
export type Account = { id: number; email: string; created_at: string; profile: Profile }
export type FarmInput = { name: string; location?: string | null; latitude: number; longitude: number; total_land_area?: number | null; land_area_unit?: string | null; soil_type?: string | null; description?: string | null }
export type Farm = FarmInput & { id: number; created_at: string; updated_at: string }
export type Crop = { id: number; farm_id: number; name: string; variety: string | null; planting_date: string | null; expected_harvest_date: string | null; cultivated_area: number | null; status: string | null }
export type Scan = { success: boolean; scan_id: number | null; predicted_disease: string | null; confidence_percentage: number | null; crop_name: string | null; uncertain: boolean; explanation: string; timestamp: string; farm_id: number | null; image_reference: string | null }
export type Zone = { id: number; farm_id: number; name: string; area_hectares: number }
export type Alert = { id: number; zone_id: number; severity: string; message: string; acknowledged: boolean }
export type Disease = { id: number; code: string; name: string; description: string }
export type Treatment = { id: number; disease_id: number; title: string; instructions: string }
export type TreatmentOption = { id: string; category: 'low_cost' | 'organic_biological' | 'standard'; name: string; benefits: string; guidance: string; approximate_cost_inr: number | null; cost_unit: string; cost_basis: string; cost_source: string | null; cost_as_of: string | null; safety: string; source_ids: string[] }
export type TreatmentSource = { id: string; name: string; url: string; published: string; accessed: string }
export type TreatmentAdvisor = { code: string; crop: string; disease: string; diagnosis_note: string; options: TreatmentOption[]; sources: TreatmentSource[]; safety_note: string; price_comparison: string }
export type ChatMessage = { id: number; question: string; answer: string | null; language?: string | null; created_at: string }
export type Weather = {
  current: { time: string; temperature_2m: number; relative_humidity_2m: number; rain: number; wind_speed_10m: number }
  current_units: Record<string, string>
  hourly: { time: string[]; temperature_2m: (number | null)[]; relative_humidity_2m: (number | null)[]; rain: (number | null)[]; wind_speed_10m: (number | null)[] }
  hourly_units: Record<string, string>
}
export type MarketCrop = { id: string; name: string; season: string; marketing_year: string }
export type MarketRecord = {
  state: string; district: string; market: string; commodity: string; variety: string | null; grade: string | null
  arrival_date: string; min_price: number | null; max_price: number | null; modal_price: number; stale: boolean
}
export type MarketPrices = {
  crop: string; records: MarketRecord[]; states: string[]; districts: string[]; markets: string[]
  source: string; source_url: string; retrieved_at: string; stale: boolean
}
export type MarketComparison = {
  comparison: {
    mandi: MarketRecord
    msp: { crop: string; variety: string; season: string; marketing_year: string; price_per_quintal: number; source: string; source_url: string; reference_date: string }
    difference_per_quintal: number; status: 'below' | 'at' | 'above'; message: string; disclaimer: string
  }
  price_report: MarketPrices
  price_source: string; price_source_url: string; prices_retrieved_at: string; price_data_stale: boolean
}
export const diseaseName = (name: string | null) => name ? name.split('___').at(-1)?.replaceAll('_', ' ').trim() || name : 'Unavailable'
export const isHealthy = (scan: Scan) => scan.predicted_disease?.split('___').at(-1)?.toLowerCase() === 'healthy'
export const dateLabel = (date: string) => new Date(date).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'short', year: 'numeric' })
export const weatherPath = (farm: Farm) => `/weather?latitude=${farm.latitude}&longitude=${farm.longitude}&days=3`
