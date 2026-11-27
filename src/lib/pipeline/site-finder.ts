import Anthropic from '@anthropic-ai/sdk'
import { MODELS } from '@/lib/models'

// Ricerca web della presenza online per le attività SENZA sito sulla scheda Google.
// Molte attività hanno un sito che non è collegato alla scheda Google: Places non lo
// restituisce, ma il sito esiste. Claude cerca sul web e propone dei candidati; la
// verifica di appartenenza avviene poi in modo deterministico (verifySiteOwnership),
// perché omonimie e domini indovinati sono frequenti.

const MODEL = MODELS.sonnet
const MAX_SEARCHES = 2

// Directory, portali e social: non sono il sito dell'attività.
const NON_OFFICIAL_HOSTS = [
  'paginegialle.', 'paginebianche.', 'miodottore.', 'dentisti24.', 'dentisti-italia.', 'virgilio.',
  'misterimprese.', 'reteimprese.', 'tripadvisor.', 'tutti-gli-orari.', 'cylex', 'prontopro.',
  'infobel.', 'yelp.', 'google.', 'goo.gl', 'facebook.', 'fb.com', 'instagram.', 'linkedin.',
  'youtube.', 'tiktok.', 'twitter.', 'x.com', 'informazione-aziende.', 'ufficiocamerale.',
  'registroimprese.', 'atoka.', 'hotfrog.', 'overplace.', 'aziende.it', 'guidamonaci.',
  'subito.it', 'kijiji.', 'thefork.', 'booking.com', 'idealista.', 'immobiliare.',
]

const SYSTEM = `Trovi la presenza online di un'attività locale italiana con una ricerca web.
Restituisci i possibili siti ufficiali (domini propri dell'attività, al massimo 3, dal più probabile) e le pagine Facebook e Instagram dell'attività.
Escludi directory e portali (paginegialle, miodottore, virgilio, misterimprese, tripadvisor e simili) e Google Maps.
Usa solo indirizzi che compaiono nei risultati della ricerca: non indovinare domini.
I candidati verranno verificati automaticamente, quindi includi anche quelli plausibili ma non certi.
Rispondi alla fine con una sola riga JSON: {"websites": [url...], "facebook": url o null, "instagram": url o null}`

export interface OnlinePresence {
  websites: string[]
  facebook: string | null
  instagram: string | null
  searches: number
}

function isHttpUrl(u: unknown): u is string {
  if (typeof u !== 'string') return false
  try {
    const p = new URL(u)
    return p.protocol === 'http:' || p.protocol === 'https:'
  } catch {
    return false
  }
}

function hostOf(u: string): string {
  return new URL(u).host.toLowerCase()
}

// Estrae e ripulisce il JSON finale della risposta (tollerante a testo attorno).
export function parsePresenceJson(text: string): Omit<OnlinePresence, 'searches'> {
  const empty = { websites: [], facebook: null, instagram: null }
  const matches = text.match(/\{[^{}]*"websites"[^{}]*\}/g)
  if (!matches) return empty
  let raw: { websites?: unknown; facebook?: unknown; instagram?: unknown }
  try {
    raw = JSON.parse(matches[matches.length - 1])
  } catch {
    return empty
  }
  const websites = (Array.isArray(raw.websites) ? raw.websites : [])
    .filter(isHttpUrl)
    .filter(u => !NON_OFFICIAL_HOSTS.some(h => hostOf(u).includes(h)))
    .slice(0, 3)
  const facebook = isHttpUrl(raw.facebook) && /(^|\.)facebook\.com$/.test(hostOf(raw.facebook)) ? raw.facebook : null
  const instagram = isHttpUrl(raw.instagram) && /(^|\.)instagram\.com$/.test(hostOf(raw.instagram)) ? raw.instagram : null
  return { websites, facebook, instagram }
}

// Una chiamata a Claude con ricerca web (~2 ricerche). Lancia in caso di errore API:
// il chiamante decide se proseguire senza.
export async function findOnlinePresence(params: {
  name: string
  comune: string
  categoria: string
}): Promise<OnlinePresence> {
  const client = new Anthropic()
  const messages: Anthropic.Beta.BetaMessageParam[] = [{
    role: 'user',
    content: `Attività: ${params.name}\nCategoria: ${params.categoria}\nComune: ${params.comune}`,
  }]

  let msg: Anthropic.Beta.BetaMessage | null = null
  let searches = 0
  // pause_turn: il server ha sospeso un turno con ricerche in corso → si rimanda per continuare.
  for (let turn = 0; turn < 3; turn++) {
    msg = await client.beta.messages.create({
      model: MODEL.id,
      max_tokens: 4000,
      system: SYSTEM,
      output_config: { effort: 'low' }, // compito di ricerca semplice
      messages,
      tools: [{
        type: 'web_search_20250305',
        name: 'web_search',
        max_uses: MAX_SEARCHES,
        user_location: { type: 'approximate', country: 'IT', region: 'Toscana', city: params.comune },
      }],
      ...(MODEL.fallback
        ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: [{ model: MODEL.fallback }] }
        : {}),
    })
    searches += msg.usage.server_tool_use?.web_search_requests ?? 0
    if (msg.stop_reason !== 'pause_turn') break
    messages.push({ role: 'assistant', content: msg.content })
  }

  if (!msg || msg.stop_reason === 'refusal') return { websites: [], facebook: null, instagram: null, searches }

  const text = msg.content.map(b => (b.type === 'text' ? b.text : '')).join('')
  return { ...parsePresenceJson(text), searches }
}
