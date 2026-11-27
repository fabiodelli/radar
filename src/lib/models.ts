// Modelli Anthropic centralizzati, usati da mail, messaggio WhatsApp e mini-audit.
// Il modello si sceglie dalla scheda prospect; il default è Sonnet 5.5.
//
// - effort: profondità del ragionamento (il thinking è sempre attivo sui modelli 5.5).
// - fallback: modello su cui l'API riprova da sola se i filtri di sicurezza rifiutano
//   la richiesta (falso positivo raro, ma così la generazione non si blocca).

export type ModelKey = 'sonnet' | 'opus' | 'haiku'
export type Effort = 'low' | 'medium' | 'high'

export interface ModelConfig {
  id: string
  label: string
  effort: Effort
  fallback: string | null
}

export const MODELS: Record<ModelKey, ModelConfig> = {
  sonnet: { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5 (standard)',      effort: 'medium', fallback: 'claude-sonnet-5' },
  opus:   { id: 'claude-opus-5-5',   label: 'Opus 5.5 (massima qualità)', effort: 'high',   fallback: 'claude-opus-5' },
  haiku:  { id: 'claude-haiku-5-5',  label: 'Haiku 5.5 (economico)',      effort: 'medium', fallback: null },
}

export const DEFAULT_MODEL: ModelKey = 'sonnet'

export function isModelKey(key: unknown): key is ModelKey {
  return typeof key === 'string' && key in MODELS
}

// Risolve la chiave logica nella configurazione, con fallback al default.
export function resolveModel(key?: unknown): ModelConfig {
  return MODELS[isModelKey(key) ? key : DEFAULT_MODEL]
}
