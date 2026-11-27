import { NextRequest, NextResponse } from 'next/server'
import type { Prospect } from '@/types/prospect'
import { buildMiniAudit } from '@/lib/handoff'
import { generateText } from '@/lib/claude'

// Il mini-audit parte dai fatti deterministici (buildMiniAudit) e li fa riscrivere
// dal modello scelto: ordinati per impatto, inquadrati come opportunità, tono "servire non vendere".
// I fatti restano la sola fonte di verità; in caso di errore API si torna al testo deterministico.
const SYSTEM_PROMPT = `Sei un consulente digitale che aiuta imprenditori locali italiani in Versilia.
Ti vengono forniti i PUNTI OGGETTIVI emersi da un'analisi tecnica del sito di un'attività.

Compito: riscrivere questi punti come un mini-audit chiaro e persuasivo per il titolare.

Regole ferme:
- Usa SOLO i fatti forniti. NON inventare problemi, dati o numeri non presenti.
- Ordina i punti dal più impattante per il business al meno rilevante.
- Inquadra ogni punto come OPPORTUNITÀ concreta, mai come colpa o critica.
- Tono calmo, diretto, concreto. Servire, non vendere.
- NON usare trattini lunghi (—), NON inventare percentuali o numeri.
- Massimo una frase per punto, linguaggio comprensibile a un non tecnico.
- Restituisci una lista numerata, senza introduzione né conclusione.
- Se i fatti indicano che il sito è in buone condizioni, dillo in una frase senza forzare problemi.`

export async function POST(req: NextRequest) {
  const { prospect, model }: { prospect: Prospect; model?: string } = await req.json()

  // Fonte di verità + fallback deterministico
  const deterministicAudit = buildMiniAudit(prospect)

  try {
    const text = await generateText({
      model,
      system: SYSTEM_PROMPT,
      prompt: `Categoria attività: ${prospect.categoria ?? 'non specificata'}\n\nPunti oggettivi rilevati:\n${deterministicAudit}`,
    })
    return NextResponse.json({ text })
  } catch (e) {
    // Errore API (rete, quota, chiave, rifiuto): nessun blocco, si usa il testo deterministico.
    console.error('[audit] generazione AI fallita, uso il testo deterministico:', e)
    return NextResponse.json({ text: deterministicAudit, fallback: true })
  }
}
