import { Button, ClubLogo, TournamentHero } from '@padelja/design-system'
import type { PublicLive } from '@padelja/shared'
import { router } from 'expo-router'
import { useCallback, useEffect, useState } from 'react'
import { View } from 'react-native'
import { BEFORE, isBefore, useCountdown } from '@/components/PublicBefore'
import { ShareButton } from '@/components/ShareButton'
import { api, errorMessage } from '@/lib/api'
import { publicDay, type T, useT } from '@/lib/i18n'
import { useLive } from '@/lib/live'

export const PUBLIC_TABS = ['live', 'schedule', 'pools', 'draws', 'results', 'photos'] as const
export type PublicTab = (typeof PUBLIC_TABS)[number]

const DONE = new Set(['FINISHED', 'WALKOVER', 'NOT_PLAYED'])

/** Vue publique d'un tournoi, rechargée en direct (temps réel, repli toutes les 15 s). */
export function usePublicLive(code: string | undefined) {
  const [view, setView] = useState<PublicLive | null>(null)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async () => {
    if (!code) return
    const res = await api.GET('/public/tournaments/{code}/live', {
      params: { path: { code: code.toUpperCase() } },
    })
    if (!res.data) return setError(errorMessage(res.error))
    setError(null)
    setView(res.data)
  }, [code])
  useEffect(() => {
    load()
    // Repli si le temps réel ne passe pas (réseau d'entreprise, proxy)
    const timer = setInterval(load, 15_000)
    return () => clearInterval(timer)
  }, [load])
  useLive(view?.tournament.id, 'public', load)
  return { view, error, reload: load }
}

/** « Reporté : prévu le 6 mars, il aura lieu le 3 avril. », vide si le tournoi n'a pas bougé. */
export const postponedLine = (
  tr: T,
  t: { postponedFrom: string | null; startsOn: string; status: string },
) =>
  t.postponedFrom && (BEFORE.has(t.status) || t.status === 'IN_PROGRESS')
    ? tr('postponed.band', {
        from: publicDay(tr, t.postponedFrom),
        to: publicDay(tr, t.startsOn),
      })
    : ''

/**
 * Bandeau bleu des pages joueur sur ordinateur : club, nom du tournoi, avancement, partage et
 * onglets. Hors de la page du tournoi, un onglet y ramène.
 */
export function PublicBand({
  view,
  tab,
  onTab,
}: {
  view: PublicLive
  tab: PublicTab | null
  onTab?: (tab: PublicTab) => void
}) {
  const tr = useT()
  const t = view.tournament
  const done = view.matches.filter((m) => DONE.has(m.status)).length
  const live = view.matches.some((m) => m.status === 'IN_PROGRESS')
  const finished = t.status === 'FINISHED' || t.status === 'EXPORTED'
  // Avant le premier match (maquette JV) : « Avant le tournoi », Poules et Photos masqués tant qu'ils sont vides
  const before = isBefore(view)
  const countdown = useCountdown(t.startsOn)
  return (
    <TournamentHero
      color={view.brand?.color}
      logo={
        <ClubLogo
          name={t.clubName}
          image={view.brand?.logoUrl ?? view.tv?.logoUrl}
          size={72}
          round
          inverse
        />
      }
      kicker={[
        tr('public.kicker', {
          club: t.clubName,
          from: publicDay(tr, t.startsOn),
          to: publicDay(tr, t.endsOn),
          code: t.code,
        }),
        postponedLine(tr, t),
      ]
        .filter(Boolean)
        .join(' · ')}
      title={t.name}
      live={
        live ? tr('publicBand.direct', { done, n: view.matches.length }) : before ? countdown : null
      }
      action={
        // Inscriptions ouvertes : le lien d'inscription, déjà présent sur téléphone, manquait sur ordinateur
        t.status === 'REGISTRATION_OPEN' ? (
          <View style={{ flexDirection: 'row' }}>
            <Button
              label={tr('public.register')}
              variant="noir"
              onPress={() =>
                router.push({ pathname: '/inscription/[code]', params: { code: t.code } })
              }
            />
            <ShareButton code={t.code} kind="schedule" />
          </View>
        ) : (
          <ShareButton code={t.code} kind="schedule" />
        )
      }
      tabs={{
        items: PUBLIC_TABS.filter((x) => x !== 'results' || finished)
          .filter(
            (x) =>
              !before || (x !== 'photos' && (x !== 'pools' || view.events.some((e) => e.pools))),
          )
          .map((x) => ({
            key: x,
            label: before && x === 'live' ? tr('public.tab.before') : tr(`public.tab.${x}`),
          })),
        active: tab ?? ('' as PublicTab),
        onSelect: (x) =>
          onTab
            ? onTab(x)
            : x === 'results'
              ? router.push({ pathname: '/podium/[code]', params: { code: t.code } })
              : router.push({ pathname: '/t/[code]', params: { code: t.code, tab: x } }),
      }}
    />
  )
}
