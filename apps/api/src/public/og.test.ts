import { describe, expect, it } from 'vitest'
import { type OgTournament, ogCardPng, ogDates, ogHtml, ogState, ogText } from './og'

const t: OgTournament = {
  code: 'K7M2QP',
  name: 'Open du Lac',
  club: 'Padel Club Bordeaux Lac',
  color: '#1f6f43',
  status: 'REGISTRATION_OPEN',
  startsOn: '2026-12-15',
  endsOn: '2026-12-16',
  events: ['P100 M', 'P25 D'],
  played: 0,
  total: 0,
}

describe('aperçu des liens', () => {
  it('dates lisibles', () => {
    expect(ogDates('2026-12-15', '2026-12-15')).toBe('15 décembre 2026')
    expect(ogDates('2026-12-15', '2026-12-16')).toBe('15 et 16 décembre 2026')
    expect(ogDates('2026-12-12', '2026-12-14')).toBe('12 au 14 décembre 2026')
    expect(ogDates('2026-12-31', '2027-01-01')).toBe('31 décembre 2026 au 1er janvier 2027')
  })

  it("état selon l'avancement", () => {
    expect(ogState(t)).toBe('Inscriptions ouvertes')
    expect(ogState({ status: 'IN_PROGRESS', played: 9, total: 18 })).toBe('En direct · 9/18 matchs')
    expect(ogState({ status: 'EXPORTED', played: 0, total: 0 })).toBe('Résultats')
  })

  it('titre et résumé par page', () => {
    expect(ogText('t', t).title).toBe('Open du Lac · Padel Club Bordeaux Lac')
    expect(ogText('t', t).description).toContain('Inscriptions ouvertes · 15 et 16 décembre 2026')
    expect(ogText('inscription', t).title).toBe("S'inscrire · Open du Lac")
    expect(ogText('podium', t).title).toBe('Podium · Open du Lac')
  })

  it('HTML échappé, image grand format', () => {
    const html = ogHtml({
      url: 'https://app.example/t/K7M2QP',
      image: 'https://api.example/og.png',
      title: 'Open <script>"x"</script>',
    })
    expect(html).toContain(
      '<meta property="og:title" content="Open &lt;script&gt;&quot;x&quot;&lt;/script&gt;">',
    )
    expect(html).toContain('summary_large_image')
    expect(html).not.toContain('<script>')
  })

  it('sans tournoi : aperçu générique sans image', () => {
    const html = ogHtml({ url: 'https://app.example', image: null })
    expect(html).toContain('Padel JA')
    expect(html).not.toContain('og:image')
  })

  it('image PNG de 1200 x 630', () => {
    const png = ogCardPng({ ...t, name: 'Grand tournoi de Noël du Padel Club Bordeaux Lac' })
    expect(png.readUInt32BE(16)).toBe(1200)
    expect(png.readUInt32BE(20)).toBe(630)
  })
})
