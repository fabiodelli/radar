import type { Signals } from '@/types/prospect'

// URL da aprire dalla scheda: quella che ha risposto davvero durante lo screening.
// Evita l'avviso "connessione non sicura" quando Google dichiara https:// ma il
// certificato non è valido (o dichiara http:// per un sito che è già su https).
// Per i record salvati prima di site_url si usa lo schema verificato (signals.https).
export function siteLink(websiteUrl: string | null | undefined, signals?: Partial<Signals>): string | null {
  if (signals?.site_url) return signals.site_url
  if (!websiteUrl) return null
  const raw = /^https?:\/\//i.test(websiteUrl) ? websiteUrl : `https://${websiteUrl}`
  try {
    const u = new URL(raw)
    if (signals?.https === true) u.protocol = 'https:'
    else if (signals?.https === false) u.protocol = 'http:'
    return u.toString()
  } catch {
    return websiteUrl
  }
}
