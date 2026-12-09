import { colors, fonts } from '@padelja/design-system'
import type { PublicLive } from '@padelja/shared'
import { StyleSheet, Text, View } from 'react-native'

type Map = NonNullable<PublicLive['courtMap']>
const hour = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Europe/Paris',
      })
    : ''

/** Cases occupées par une piste : 2 × 1, ou 1 × 2 si elle est verticale. */
export const courtSize = (c: { vertical: boolean }) => (c.vertical ? [1, 2] : [2, 1])

/**
 * Vue TV « plan du club » (PJA-105) : chaque piste à sa place, match en cours avec score et
 * chronomètre, match suivant ; une piste indisponible est barrée. Lisible à 5 m en 1080p.
 */
export function CourtMap({ view }: { view: PublicLive }) {
  const map: Map = view.courtMap ?? []
  const cols = Math.max(...map.map((c) => c.x + (courtSize(c)[0] ?? 2)))
  const rows = Math.max(...map.map((c) => c.y + (courtSize(c)[1] ?? 1)))
  const scores = new Map(
    view.events.flatMap((e) => [
      ...(e.draw?.matches ?? []).map((m) => [m.id, m.score] as const),
      ...(e.pools?.pools ?? []).flatMap((p) => p.matches.map((m) => [m.id, m.score] as const)),
    ]),
  )
  return (
    <View style={styles.map}>
      {map.map((c) => {
        const [w = 2, h = 1] = courtSize(c)
        const playing = view.matches.find((m) => m.court === c.name && m.status === 'IN_PROGRESS')
        const next = view.matches.find(
          (m) => m.court === c.name && ['PENDING', 'READY', 'CALLED'].includes(m.status),
        )
        const score = playing ? scores.get(playing.id) : null
        return (
          <View
            key={c.name}
            style={[
              styles.court,
              {
                left: `${(c.x / cols) * 100}%`,
                top: `${(c.y / rows) * 100}%`,
                width: `${(w / cols) * 100}%`,
                height: `${(h / rows) * 100}%`,
              },
            ]}
          >
            <View style={[styles.inner, playing && styles.on, !c.active && styles.off]}>
              <Text style={[styles.name, playing && styles.ink]} numberOfLines={1}>
                {c.name}
              </Text>
              {!c.active ? (
                <Text style={styles.state}>INDISPONIBLE</Text>
              ) : playing ? (
                <>
                  <Text style={[styles.teams, styles.ink]} numberOfLines={2}>
                    {playing.teamA}
                    {'\n'}
                    {playing.teamB}
                  </Text>
                  <Text style={[styles.meta, styles.ink]} numberOfLines={1}>
                    {score?.length ? score.map((s) => `${s.a}-${s.b}`).join(' ') : 'EN COURS'}
                    {playing.startedAt
                      ? ` · ${Math.max(0, Math.round((Date.now() - Date.parse(playing.startedAt)) / 60_000))} min`
                      : ''}
                  </Text>
                </>
              ) : (
                <Text style={styles.state}>LIBRE</Text>
              )}
              {c.active && next ? (
                <Text style={[styles.meta, playing && styles.ink]} numberOfLines={1}>
                  Ensuite {hour(next.scheduledAt)} · {next.teamA ?? '?'} — {next.teamB ?? '?'}
                </Text>
              ) : null}
            </View>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  map: { flex: 1, position: 'relative' },
  court: { position: 'absolute', padding: 10 },
  inner: {
    flex: 1,
    borderWidth: 4,
    borderColor: colors.papier,
    padding: 16,
    gap: 6,
    overflow: 'hidden',
  },
  on: { backgroundColor: colors.papier },
  off: { borderStyle: 'dashed', opacity: 0.5 },
  name: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: colors.papier },
  teams: {
    fontFamily: fonts.monoBold,
    fontSize: 30,
    color: colors.papier,
    textTransform: 'uppercase',
  },
  state: { fontFamily: fonts.monoBold, fontSize: 32, color: colors.grisTexte },
  meta: { fontFamily: fonts.monoMedium, fontSize: 24, color: colors.grisTexte },
  ink: { color: colors.encre },
})
