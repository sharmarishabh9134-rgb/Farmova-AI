import catalog from './treatment_advisor.json'
import type { TreatmentAdvisor, TreatmentOption, TreatmentSource } from '../api'

type CatalogEntry = typeof catalog.diseases[keyof typeof catalog.diseases]

export const normalizeTreatmentCode = (code: string) => code.trim().replace(/\s+/g, '_').toLowerCase()

export const verifiedTreatmentDiseases = Object.entries(catalog.diseases).map(([code, entry]) => ({
  code,
  name: `${entry.crop} · ${entry.disease}`,
  crop: entry.crop,
  disease: entry.disease,
}))

export function getLocalTreatmentReport(code: string): TreatmentAdvisor | undefined {
  const normalized = normalizeTreatmentCode(code)
  const entry = catalog.diseases[normalized as keyof typeof catalog.diseases] as CatalogEntry | undefined
  if (!entry) return undefined
  const options = entry.options as TreatmentOption[]
  const sourceIds = new Set(options.flatMap(option => option.source_ids))
  return {
    code: normalized,
    crop: entry.crop,
    disease: entry.disease,
    diagnosis_note: entry.diagnosis_note,
    options,
    sources: catalog.sources.filter(source => sourceIds.has(source.id)) as TreatmentSource[],
    safety_note: catalog.global_safety,
    price_comparison: 'Prices are unavailable for all listed options; no cost ranking is possible.',
  }
}
