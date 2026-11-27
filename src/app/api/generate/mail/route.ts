import { NextRequest, NextResponse } from 'next/server'
import type { Prospect } from '@/types/prospect'
import type { LivePlaceData } from '@/types/google'
import { buildRecapText } from '@/lib/handoff'
import { generateText } from '@/lib/claude'

const SYSTEM_PROMPT = `Scrivi una email di outreach B2B a freddo per conto di Fabio Delli, rivolta a imprenditori locali italiani.

Chi è Fabio (usa per tono e posizionamento, non elencarlo meccanicamente):
- Professionista digitale indipendente della Versilia, NON un'agenzia.
- Interlocutore unico: segue ogni progetto in diretta dall'inizio alla fine, senza catene di referenti o account manager.
- Niente pacchetti in serie: ogni intervento parte da un problema reale dell'attività.
- Si occupa di siti web e soluzioni digitali, incluse integrazioni AI (assistenti multilingue, automazioni) quando portano valore concreto.

Regole ferme:
- Se la scheda contiene "Servizi da proporre" o "Note di Fabio (scoperture, visita, idee)", trattali come indicazioni prioritarie: l'angolo dell'email deve riflettere quei servizi e quelle osservazioni dirette, che valgono più dei segnali tecnici automatici della scheda.
- Tono calmo, diretto, non commerciale. Servire, non vendere.
- NON usare trattini lunghi (—), NON usare numeri o percentuali nel corpo.
- NON usare la parola "artigiano" o "artigianale". NON definire mai Fabio un'agenzia.
- Descrivi il divario SOLO come opportunità concreta, in positivo. NON usare mai parole come "critica", "colpa", "problema", "giudizio", "difetto", "errore" — nemmeno per negarle: scrivere "non è una critica" evoca comunque l'idea di critica. Non nominare ciò che il messaggio NON è; punta dritto a ciò che si può guadagnare.
- Nella prima email NON parlare di costi, prezzo, budget né di "dove va l'investimento": il focus è il valore per LORO (es. più clienti raggiunti), non il modello di lavoro di Fabio. La leva economica si usa più avanti, di persona o nei follow-up.
- NON pre-impegnarti sull'entità dell'intervento: non promettere di conservare il sito esistente, non dire cose come "non serve rifare tutto da capo" o "solo piccoli ritocchi". A seconda del caso l'intervento può essere una realizzazione nuova da zero oppure un aggiornamento dell'esistente: lascia lo scope aperto e parla del risultato per loro, non di quanto lavoro comporta.
- Oggetto: breve, specifico, non generico.
- Corpo: max 4 paragrafi corti. Primo paragrafo: chi è Fabio e perché scrive QUESTA email a LORO.
- Chiudi con un invito al confronto senza impegno: una risposta a questa email o una breve telefonata, come preferiscono. Ricorda con naturalezza che il numero di telefono e gli altri contatti sono sul sito, per rendere facile mettersi in contatto. NON inserire il numero di telefono nel testo della mail.
- Firma esattamente così, su righe separate:
Fabio Delli
www.fabiodelli.com
- Restituisci SOLO l'email (oggetto + corpo + firma), senza spiegazioni.`

export async function POST(req: NextRequest) {
  // Flag fase 2: useWebSearch (non attivo in v1, struttura predisposta)
  const { prospect, liveData, model }: {
    prospect: Prospect
    liveData: LivePlaceData | null
    model?: string
  } = await req.json()

  const recap = buildRecapText(prospect, liveData)

  try {
    const text = await generateText({
      model,
      system: SYSTEM_PROMPT,
      prompt: `Scrivi l'email per questo prospect:\n\n${recap}`,
    })
    return NextResponse.json({ text })
  } catch (e: unknown) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Errore generazione' },
      { status: 500 }
    )
  }
}
