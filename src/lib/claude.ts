import Anthropic from '@anthropic-ai/sdk'
import { resolveModel } from '@/lib/models'

// Beta per il retry automatico lato server su un modello di riserva in caso di rifiuto.
const FALLBACK_BETA = 'server-side-fallback-2026-07-01'

interface GenerateTextParams {
  model?: unknown // chiave logica (sonnet/opus/haiku), validata da resolveModel
  system: string
  prompt: string
  maxTokens?: number
}

// Unico punto di chiamata ad Anthropic per i generatori di testo.
// Restituisce solo il testo finale (i blocchi di thinking vengono scartati) e lancia
// un errore leggibile se il modello rifiuta, si interrompe o risponde vuoto.
export async function generateText({
  model,
  system,
  prompt,
  maxTokens = 16000, // ampio margine: il thinking adattivo consuma token prima del testo
}: GenerateTextParams): Promise<string> {
  const cfg = resolveModel(model)
  const client = new Anthropic()

  const msg = await client.beta.messages.create({
    model: cfg.id,
    max_tokens: maxTokens,
    system,
    messages: [{ role: 'user', content: prompt }],
    output_config: { effort: cfg.effort },
    ...(cfg.fallback
      ? { betas: [FALLBACK_BETA], fallbacks: [{ model: cfg.fallback }] }
      : {}),
  })

  if (msg.stop_reason === 'refusal') {
    throw new Error('Il modello ha rifiutato la richiesta. Riprova o cambia modello.')
  }
  if (msg.stop_reason === 'max_tokens') {
    throw new Error('Risposta troncata (limite di token raggiunto). Riprova.')
  }

  const text = msg.content
    .map(b => (b.type === 'text' ? b.text : ''))
    .join('')
    .trim()

  if (!text) throw new Error('Il modello ha restituito una risposta vuota. Riprova.')
  return text
}
