interface Detector { detect(text: string): Promise<{ detectedLanguage: string; confidence: number }[]> }

/** Chrome's on-device Language Detector when present; otherwise assume a Portuguese letter. */
export async function detectLanguage(text: string): Promise<string> {
  const api = (globalThis as { LanguageDetector?: { create(): Promise<Detector> } }).LanguageDetector
  if (!api) return 'pt'
  try {
    const [top] = await (await api.create()).detect(text.slice(0, 2000))
    return top && top.confidence > 0.5 ? top.detectedLanguage.split('-')[0] : 'pt'
  } catch {
    return 'pt'
  }
}
