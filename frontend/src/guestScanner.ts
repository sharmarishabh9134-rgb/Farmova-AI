import type { Scan } from './api'

export const guestModelCard = 'https://huggingface.co/rodynaemad/plant-disease-dinov2-small'
const modelRoot = new URL(`${import.meta.env.BASE_URL}models/guest/`, window.location.origin).href
const runtimeRoot = new URL(`${import.meta.env.BASE_URL}models/guest/`, window.location.origin).href
type Tensor = { data: Float32Array }
type Runtime = {
  env: { wasm: { numThreads: number; wasmPaths: string } }
  Tensor: new (type: 'float32', data: Float32Array, shape: number[]) => Tensor
  InferenceSession: { create: (url: string, options: { executionProviders: string[] }) => Promise<{
    run: (inputs: Record<string, Tensor>, outputs?: string[]) => Promise<Record<string, Tensor>>
  }> }
}
type Processor = { size?: { height?: number; width?: number; shortest_edge?: number }; do_center_crop?: boolean; image_mean?: number[]; image_std?: number[] }

async function json<T>(path: string): Promise<T> {
  const response = await fetch(modelRoot + path, { signal: AbortSignal.timeout(15000) })
  if (!response.ok) throw new Error('Model metadata is unavailable.')
  return response.json()
}

async function load() {
  const [ort, configuration, processor] = await Promise.all([
    import('onnxruntime-web/wasm') as unknown as Promise<Runtime>,
    json<{ id2label: Record<string, string> }>('config.json'),
    json<Processor>('preprocessor_config.json'),
  ])
  ort.env.wasm.numThreads = 1
  ort.env.wasm.wasmPaths = runtimeRoot
  if (!configuration.id2label || Object.keys(configuration.id2label).length !== 38) throw new Error('Model class labels are unavailable.')
  const session = await ort.InferenceSession.create(modelRoot + 'onnx/model_with_features.onnx', { executionProviders: ['wasm'] })
  return { ort, session, labels: configuration.id2label, processor }
}

let model: ReturnType<typeof load> | undefined

function getModel() {
  return model ??= load().catch(() => { model = undefined; throw new Error('The browser model could not load. Check your connection and retry.') })
}

export function preloadGuestModel() {
  void getModel().catch(() => undefined)
}

async function withDeadline<T>(operation: Promise<T>, message: string): Promise<T> {
  let timer: number | undefined
  try {
    return await Promise.race([
      operation,
      new Promise<never>((_, reject) => { timer = window.setTimeout(() => reject(new Error(message)), 90_000) }),
    ])
  } finally {
    window.clearTimeout(timer)
  }
}

function normaliseCrop(value: string) { return value.trim().toLowerCase().replaceAll('_', ' ').split(' (')[0] }

export async function scanGuestPhoto(file: File, crop: string): Promise<Scan> {
  const image = await createImageBitmap(file)
  try {
    if (image.width < 16 || image.height < 16 || image.width * image.height > 12_000_000) throw new Error('Use a photo with sides of at least 16 pixels and no more than 12 megapixels.')
    const { ort, session, labels, processor } = await withDeadline(getModel(), 'The model is taking too long to load. Check your connection and try again.')
    const guess = normaliseCrop(crop)
    const expected = guess === 'maize' ? 'corn' : guess === 'bell pepper' ? 'pepper, bell' : guess
    if (expected && !Object.values(labels).some(label => normaliseCrop(label.split('___')[0]) === expected)) {
      throw new Error('The browser model does not support that crop. Check the crop name and try again.')
    }
    const canvas = document.createElement('canvas')
    const size = 224
    canvas.width = canvas.height = size
    const context = canvas.getContext('2d', { willReadFrequently: true })
    if (!context) throw new Error('Image preprocessing is unavailable.')
    const shortestEdge = processor.size?.shortest_edge
    const scale = (shortestEdge ?? 256) / Math.min(image.width, image.height)
    const width = shortestEdge ? image.width * scale : processor.size?.width ?? size
    const height = shortestEdge ? image.height * scale : processor.size?.height ?? size
    if (processor.do_center_crop !== false && shortestEdge) context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height)
    else context.drawImage(image, 0, 0, size, size)
    const rgba = context.getImageData(0, 0, size, size).data
    const mean = processor.image_mean ?? [.485, .456, .406]
    const std = processor.image_std ?? [.229, .224, .225]
    const input = new Float32Array(3 * size * size)
    let luminance = 0
    let squared = 0
    for (let pixel = 0; pixel < size * size; pixel++) {
      const l = (.2126 * rgba[pixel * 4] + .7152 * rgba[pixel * 4 + 1] + .0722 * rgba[pixel * 4 + 2]) / 255
      luminance += l; squared += l * l
      for (let channel = 0; channel < 3; channel++) {
        input[channel * size * size + pixel] = (rgba[pixel * 4 + channel] / 255 - mean[channel]) / std[channel]
      }
    }
    const uncertainty = (explanation: string, confidence: number | null = null): Scan => ({
      success: false, scan_id: null, predicted_disease: null, confidence_percentage: confidence,
      crop_name: crop.trim(), uncertain: true, explanation, timestamp: new Date().toISOString(), farm_id: null, image_reference: null,
    })
    const average = luminance / (size * size)
    if (average < .15 || squared / (size * size) - average * average < .005) {
      return uncertainty('The image is dark or lacks detail. Retake a clearly lit photo of one leaf.')
    }
    const { logits } = await withDeadline(session.run({ pixel_values: new ort.Tensor('float32', input, [1, 3, size, size]) }, ['logits']), 'The scan took too long. Try a different browser or device.')
    if (logits?.data.length !== 38 || !Array.from(logits.data).every(Number.isFinite)) throw new Error('The model returned invalid results.')
    const scores = Array.from(logits.data)
    const largest = Math.max(...scores)
    const weights = scores.map(value => Math.exp(value - largest))
    const total = weights.reduce((sum, value) => sum + value, 0)
    const ranked = weights.map((value, index) => ({ probability: value / total, label: labels[String(index)] }))
      .sort((a, b) => b.probability - a.probability)
    const top = ranked[0]
    if (!top.label?.includes('___')) throw new Error('The model returned an unknown class.')
    const [suggestedCrop] = top.label.split('___')
    if (expected && normaliseCrop(suggestedCrop) !== expected) {
      return uncertainty(`You entered ${crop.trim()}, but the model’s leading crop was ${suggestedCrop.replaceAll('_', ' ')}. Verify the plant species before retrying. No disease was assigned.`)
    }
    const confidence = Math.round(top.probability * 1000) / 10
    const minimumScore = expected ? .85 : .95
    if (top.probability < minimumScore || top.probability - ranked[1].probability < .25) {
      return uncertainty('The model did not distinguish a condition reliably. Retake the photo or seek expert verification.', confidence)
    }
    return { ...uncertainty('Third-party browser screening suggestion. Verify symptoms before treatment.', confidence),
      success: true, uncertain: false, predicted_disease: top.label, crop_name: crop.trim() || suggestedCrop.replaceAll('_', ' ') }
  } finally { image.close() }
}
