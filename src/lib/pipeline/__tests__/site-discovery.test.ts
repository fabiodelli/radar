import { describe, it, expect } from 'vitest'
import { matchesBusiness, distinctiveNameTokens, describeHttpsIssue } from '../site-fetcher'
import { parsePresenceJson } from '../site-finder'
import { computeWeaknessScore } from '../scorer'
import { generateAngolo } from '../recommender'
import { siteLink } from '../../site-link'

// Casi reali emersi dalla diagnosi dello screening (nov 2026).

describe('distinctiveNameTokens', () => {
  it('scarta parole di categoria, forma societaria e titoli', () => {
    expect(distinctiveNameTokens('Studio Dentistico Dott. Gabriele Gori', 'Viareggio')).toEqual(['gabriele', 'gori'])
    expect(distinctiveNameTokens('Autofficina Pardini Snc Di Pardini Valter & C.', 'Forte dei Marmi')).toEqual(['pardini', 'valter'])
  })
  it("unisce l'apostrofo (D'Amelio → damelio)", () => {
    expect(distinctiveNameTokens("Studio dentistico D'Amelio", 'Viareggio')).toEqual(['damelio'])
  })
  it('esclude le parole del comune', () => {
    expect(distinctiveNameTokens('Auto 2 viareggio di Fabrizio Polloni', 'Viareggio')).toEqual(['fabrizio', 'polloni'])
  })
  it('ripiega su parole corte se non ce ne sono di lunghe', () => {
    expect(distinctiveNameTokens('EOS s.r.l. Odontoiatria', 'Camaiore')).toEqual(['eos'])
  })
})

describe('matchesBusiness', () => {
  const damelio = { name: "Studio dentistico D'Amelio", comune: 'Viareggio', phones: ['0584 48598', '+39 0584 48598'] }

  it('accetta il sito se compare il telefono Google, con qualunque separatore', () => {
    expect(matchesBusiness('<footer>Tel. 0584.48598</footer>', damelio)).toBe('telefono')
    expect(matchesBusiness('<a href="tel:+39058448598">chiama</a>', damelio)).toBe('telefono')
  })
  it('accetta con nome distintivo + comune nel testo', () => {
    expect(matchesBusiness("<h1>Studio Dentistico D'Amelio</h1><p>Via Farabola, Viareggio</p>", damelio)).toBe('nome_e_comune')
  })
  it('rifiuta un omonimo in un altro comune (DentalSì di Marcianise vs Dental Si di Camaiore)', () => {
    const dentalSi = { name: 'Dental Si', comune: 'Camaiore', phones: ['0584 984505'] }
    const html = '<title>DentalSì | Studio Dentistico a Marcianise</title> Tel. 0823 827648'
    expect(matchesBusiness(html, dentalSi)).toBeNull()
  })
  it('rifiuta un sito che contiene solo parte del nome (bagnopiero.it per Giordano Gian Piero)', () => {
    const giordano = { name: 'Giordano Gian Piero', comune: 'Forte dei Marmi', phones: ['0584 80184'] }
    expect(matchesBusiness('<h1>Bagno Piero</h1> spiaggia a Forte dei Marmi, tel 0584 81234', giordano)).toBeNull()
  })
  it('ignora il testo dentro gli script', () => {
    const html = "<script>var x = \"D'Amelio Viareggio\"</script><p>Benvenuti</p>"
    expect(matchesBusiness(html, { ...damelio, phones: [] })).toBeNull()
  })
})

describe('parsePresenceJson', () => {
  it("estrae l'ultima riga JSON e scarta directory e social dai siti", () => {
    const text = 'Ho cercato...\n{"websites": ["https://www.studiodentisticodamelio.it", "https://www.paginegialle.it/x", "https://www.facebook.com/damelio"], "facebook": "https://www.facebook.com/damelio", "instagram": null}'
    expect(parsePresenceJson(text)).toEqual({
      websites: ['https://www.studiodentisticodamelio.it'],
      facebook: 'https://www.facebook.com/damelio',
      instagram: null,
    })
  })
  it('scarta social con dominio sbagliato e URL non valide', () => {
    const text = '{"websites": ["non-un-url", "ftp://x.it"], "facebook": "https://evil.com/facebook.com", "instagram": "https://www.instagram.com/x/"}'
    expect(parsePresenceJson(text)).toEqual({ websites: [], facebook: null, instagram: 'https://www.instagram.com/x/' })
  })
  it('restituisce vuoto se manca il JSON', () => {
    expect(parsePresenceJson('Non ho trovato nulla.')).toEqual({ websites: [], facebook: null, instagram: null })
  })
})

describe('describeHttpsIssue', () => {
  it('traduce i codici TLS in motivi leggibili', () => {
    expect(describeHttpsIssue('CERT_HAS_EXPIRED')).toBe('certificato scaduto')
    expect(describeHttpsIssue('ERR_TLS_CERT_ALTNAME_INVALID')).toBe('certificato intestato a un altro dominio')
    expect(describeHttpsIssue('DEPTH_ZERO_SELF_SIGNED_CERT')).toBe('certificato autofirmato')
    expect(describeHttpsIssue('ECONNREFUSED')).toBe('HTTPS non disponibile')
  })
})

describe('sito trovato con ricerca web', () => {
  const base = { has_website: true, https: true, mobile_viewport: true, page_count_estimate: 10 }
  it('vale +1 nello score (sito non collegato alla scheda Google)', () => {
    const google = computeWeaknessScore({ ...base, website_source: 'google' }, 'dentista')
    const ricerca = computeWeaknessScore({ ...base, website_source: 'ricerca_web' }, 'dentista')
    expect(ricerca - google).toBe(1)
  })
  it("genera l'angolo dedicato", () => {
    expect(generateAngolo({ ...base, website_source: 'ricerca_web' }, 'dentista')).toContain('non è collegato alla scheda Google')
  })
  it("usa il motivo del certificato nell'angolo HTTPS", () => {
    const angolo = generateAngolo({ ...base, https: false, https_issue: 'certificato scaduto' }, 'officina')
    expect(angolo).toContain('certificato scaduto')
  })
})

describe('siteLink', () => {
  it("preferisce l'URL che ha risposto davvero", () => {
    expect(siteLink('https://www.cerrai.com/', { https: false, site_url: 'http://www.cerrai.com/' })).toBe('http://www.cerrai.com/')
  })
  it('per i record vecchi corregge lo schema secondo HTTPS verificato', () => {
    expect(siteLink('https://www.cerrai.com/', { https: false })).toBe('http://www.cerrai.com/')
    expect(siteLink('http://www.dentistagiordano.it/', { https: true })).toBe('https://www.dentistagiordano.it/')
  })
  it('lascia invariato se HTTPS non è stato verificato', () => {
    expect(siteLink('http://www.autosportversilia.com/', { https: null })).toBe('http://www.autosportversilia.com/')
    expect(siteLink(null, {})).toBeNull()
  })
})
