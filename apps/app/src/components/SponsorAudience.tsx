import { Button, colors, Field, fonts, Meta, rules, useToastError } from '@padelja/design-system'
import type { SponsorStats } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { getLocale, tr } from '@/lib/i18n'
import { printHtml } from '@/lib/print'

const iso = (d: Date) => d.toISOString().slice(0, 10)
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const duration = (s: number) =>
  s >= 3600
    ? tr('sponsorAudience.hMin', { text: Math.floor(s / 3600), text2: Math.round((s % 3600) / 60) })
    : `${Math.round(s / 60)} min`

/** Rapport PDF à remettre à un sponsor (ou au club, tous sponsors), une page A4. */
function reportHtml(stats: SponsorStats, only?: string) {
  const rows = stats.sponsors.filter((s) => !only || s.name === only)
  const visitors = stats.tournaments.reduce((n, t) => n + t.visitors, 0)
  return `<!doctype html><html lang="${getLocale()}"><meta charset="utf-8"><title>${tr('sponsorAudience.titre')}</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:40px;color:#111}h1{font-size:28px;margin:0}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #111;padding:6px;text-align:left}td.n,th.n{text-align:right}</style>
<h1>${tr('sponsorAudience.titre')} ${only ? `· ${esc(only)}` : tr('sponsorAudience.sponsors')}</h1>
<p>${tr('sponsorAudience.periode', { from: stats.from, to: stats.to, n: visitors })}</p>
<table><tr><th>${tr('sponsorAudience.sponsor')}</th><th class="n">${tr('sponsorAudience.affichages')}</th><th class="n">${tr('sponsorAudience.tempsTv')}</th><th class="n">${tr('sponsorAudience.clicsSite')}</th></tr>
${rows.map((s) => `<tr><td>${esc(s.name)}</td><td class="n">${s.views}</td><td class="n">${duration(s.tvSeconds)}</td><td class="n">${s.clicks}</td></tr>`).join('')}
</table>
<table><tr><th>${tr('ja.tournoi')}</th><th class="n">${tr('sponsorAudience.visiteurs')}</th></tr>
${stats.tournaments.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${t.visitors}</td></tr>`).join('')}
</table>
<p style="color:#555;margin-top:24px">${tr('sponsorAudience.mesure')}</p></html>`
}

/** Audience des sponsors (PJA-106) : tableau par période et rapport PDF par sponsor. */
export function SponsorAudience({ clubId }: { clubId: string }) {
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 86_400_000)))
  const [to, setTo] = useState(iso(new Date()))
  const [stats, setStats] = useState<SponsorStats | null>(null)
  const [, setError] = useToastError()

  const load = useCallback(async () => {
    const res = await api.GET('/clubs/{clubId}/sponsor-stats', {
      params: { path: { clubId }, query: { from, to } },
    })
    setStats(res.data ?? null)
    const failure = (res as { error?: unknown }).error
    setError(failure ? errorMessage(failure) : null)
  }, [clubId, from, to])
  // biome-ignore lint/correctness/useExhaustiveDependencies: chargé à l'ouverture, puis sur « Afficher »
  useEffect(() => {
    load()
  }, [clubId])

  return (
    <View style={styles.box}>
      <Text style={styles.h2}>{tr('sponsorAudience.audienceSponsors')}</Text>
      <View style={styles.inline}>
        <View style={styles.field}>
          <Field
            label={tr('sponsorAudience.texte')}
            value={from}
            onChangeText={setFrom}
            placeholder="2027-01-01"
          />
        </View>
        <View style={styles.field}>
          <Field
            label={tr('sponsorAudience.texte2')}
            value={to}
            onChangeText={setTo}
            placeholder="2027-01-31"
          />
        </View>
        <Button label={tr('ja.afficher')} variant="contour" onPress={load} />
        {stats ? (
          <Button
            label={tr('sponsorAudience.pdfTousSponsors')}
            variant="contour"
            onPress={() => printHtml(reportHtml(stats))}
          />
        ) : null}
      </View>
      {stats?.sponsors.length === 0 ? (
        <Meta>{tr('sponsorAudience.aucuneDonneeSurPeriode')}</Meta>
      ) : null}
      {stats?.sponsors.map((s) => (
        <View key={s.name} style={styles.row}>
          <Text style={[styles.cell, styles.grow]}>{s.name}</Text>
          <Text style={styles.cell}>{tr('sponsorAudience.vues', { views: s.views })}</Text>
          <Text style={styles.cell}>
            {tr('sponsorAudience.tv', { tvSeconds: duration(s.tvSeconds) })}
          </Text>
          <Text style={styles.cell}>{tr('sponsorAudience.clics', { clicks: s.clicks })}</Text>
          <Button
            label={tr('ja.pdf')}
            variant="discret"
            onPress={() => printHtml(reportHtml(stats, s.name))}
          />
        </View>
      ))}
      {stats?.tournaments.map((t) => (
        <Meta key={t.code}>
          {tr('sponsorAudience.visiteursUniques', { name: t.name, visitors: t.visitors })}
        </Meta>
      ))}
      <Meta>{tr('sponsorAudience.sansCookieNiDonnee')}</Meta>
    </View>
  )
}

const styles = StyleSheet.create({
  box: { gap: 8, marginTop: 12 },
  h2: { fontFamily: fonts.monoBold, fontSize: 13, letterSpacing: 0.7, color: colors.encre },
  inline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: 8 },
  field: { minWidth: 140 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: rules.ligne,
    borderColor: colors.encre,
    paddingVertical: 4,
  },
  grow: { flex: 1 },
  cell: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre },
})
