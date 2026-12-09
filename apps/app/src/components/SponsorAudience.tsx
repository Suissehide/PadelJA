import { Button, colors, Field, fonts, rules } from '@padelja/design-system'
import type { SponsorStats } from '@padelja/shared'
import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { printHtml } from '@/lib/print'

const iso = (d: Date) => d.toISOString().slice(0, 10)
const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c)
const duration = (s: number) =>
  s >= 3600
    ? `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`
    : `${Math.round(s / 60)} min`

/** Rapport PDF à remettre à un sponsor (ou au club, tous sponsors), une page A4. */
function reportHtml(stats: SponsorStats, only?: string) {
  const rows = stats.sponsors.filter((s) => !only || s.name === only)
  const visitors = stats.tournaments.reduce((n, t) => n + t.visitors, 0)
  return `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Audience</title>
<style>body{font:14px/1.5 system-ui,sans-serif;margin:40px;color:#111}h1{font-size:28px;margin:0}table{border-collapse:collapse;width:100%;margin-top:16px}td,th{border-bottom:1px solid #111;padding:6px;text-align:left}td.n,th.n{text-align:right}</style>
<h1>Audience ${only ? `· ${esc(only)}` : 'des sponsors'}</h1>
<p>Du ${stats.from} au ${stats.to} · ${visitors} visiteurs uniques des pages en direct</p>
<table><tr><th>Sponsor</th><th class="n">Affichages en ligne</th><th class="n">Temps à l'écran TV</th><th class="n">Clics vers le site</th></tr>
${rows.map((s) => `<tr><td>${esc(s.name)}</td><td class="n">${s.views}</td><td class="n">${duration(s.tvSeconds)}</td><td class="n">${s.clicks}</td></tr>`).join('')}
</table>
<table><tr><th>Tournoi</th><th class="n">Visiteurs uniques</th></tr>
${stats.tournaments.map((t) => `<tr><td>${esc(t.name)}</td><td class="n">${t.visitors}</td></tr>`).join('')}
</table>
<p style="color:#555;margin-top:24px">Mesure sans cookie ni donnée personnelle : un visiteur est compté une fois par jour et par tournoi.</p></html>`
}

/** Audience des sponsors (PJA-106) : tableau par période et rapport PDF par sponsor. */
export function SponsorAudience({ clubId }: { clubId: string }) {
  const [from, setFrom] = useState(iso(new Date(Date.now() - 30 * 86_400_000)))
  const [to, setTo] = useState(iso(new Date()))
  const [stats, setStats] = useState<SponsorStats | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      <Text style={styles.h2}>AUDIENCE DES SPONSORS</Text>
      <View style={styles.inline}>
        <View style={styles.field}>
          <Field label="Du" value={from} onChangeText={setFrom} placeholder="2027-01-01" />
        </View>
        <View style={styles.field}>
          <Field label="Au" value={to} onChangeText={setTo} placeholder="2027-01-31" />
        </View>
        <Button label="Afficher" variant="contour" onPress={load} />
        {stats ? (
          <Button
            label="PDF tous sponsors"
            variant="contour"
            onPress={() => printHtml(reportHtml(stats))}
          />
        ) : null}
      </View>
      {stats?.sponsors.length === 0 ? (
        <Text style={styles.meta}>Aucune donnée sur la période.</Text>
      ) : null}
      {stats?.sponsors.map((s) => (
        <View key={s.name} style={styles.row}>
          <Text style={[styles.cell, styles.grow]}>{s.name}</Text>
          <Text style={styles.cell}>{s.views} vues</Text>
          <Text style={styles.cell}>{duration(s.tvSeconds)} TV</Text>
          <Text style={styles.cell}>{s.clicks} clics</Text>
          <Button
            label="PDF"
            variant="discret"
            onPress={() => printHtml(reportHtml(stats, s.name))}
          />
        </View>
      ))}
      {stats?.tournaments.map((t) => (
        <Text key={t.code} style={styles.meta}>
          {t.name} : {t.visitors} visiteurs uniques
        </Text>
      ))}
      <Text style={styles.meta}>
        Sans cookie ni donnée personnelle : pas de bandeau de consentement. Chiffres à jour en
        continu.
      </Text>
      {error ? <Text style={styles.error}>{error}</Text> : null}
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
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  error: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.alerte },
})
