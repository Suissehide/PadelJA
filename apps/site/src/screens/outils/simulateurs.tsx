'use client'

import { Choices, colors, Field, fonts } from '@padelja/design-system'
import { accessibleCategories, placesForPoints } from '@padelja/fft-rules'
import { Link, router, useLocalSearchParams } from 'expo-router'
import { StyleSheet, View } from 'react-native'
import { SitePage, site } from '@/components/Site'
import { Text, useT } from '@/i18n'
import { ordinal } from '@/i18n/locales'

type Gender = 'MEN' | 'WOMEN' | 'MIXED'
const rank = (v?: string) => (v && Number(v) > 0 ? Number(v) : null)

/**
 * Simulateurs joueurs (PJA-102) : catégories accessibles et place visée, à partir des valeurs saisies
 * (aucun classement récupéré). Les champs sont dans l'adresse : la page se partage telle quelle.
 */
export default function Simulators() {
  const t = useT()
  const q = useLocalSearchParams<{
    g?: Gender
    a?: string
    b?: string
    pts?: string
    pairs?: string
  }>()
  const gender: Gender = q.g ?? 'MEN'
  const set = (p: Partial<typeof q>) => router.setParams(p)
  const sexes =
    gender === 'WOMEN'
      ? (['F', 'F'] as const)
      : gender === 'MIXED'
        ? (['F', 'M'] as const)
        : (['M', 'M'] as const)
  const open = accessibleCategories(gender, [
    { sex: sexes[0], ranking: rank(q.a) },
    { sex: sexes[1], ranking: rank(q.b) },
  ])
  const missing = Number(q.pts)
  const pairs = Number(q.pairs ?? 16)
  const options =
    missing > 0 && pairs >= 4 && pairs <= 128
      ? placesForPoints(missing, { pairs, gender: gender === 'WOMEN' ? 'WOMEN' : 'MEN' })
      : []

  return (
    <SitePage
      page="outil-simulateurs"
      title="Simulateurs de points FFT padel"
      description="À quels tournois FFT padel pouvez-vous vous inscrire selon votre classement, et quel résultat vous faut-il pour gagner les points qui manquent."
    >
      <Text style={site.kicker}>OUTIL GRATUIT · SANS COMPTE</Text>
      <Text style={site.h1}>Simulateurs de points</Text>
      <Text style={site.p}>
        Saisissez vos valeurs : rien n'est récupéré automatiquement. Règles de la saison en cours.
      </Text>

      <Text style={site.h2}>Catégories accessibles</Text>
      <Choices<Gender>
        options={[
          { value: 'MEN', label: t('Messieurs') },
          { value: 'WOMEN', label: t('Dames') },
          { value: 'MIXED', label: t('Mixte') },
        ]}
        value={gender}
        onChange={(g) => set({ g })}
      />
      <View style={site.row}>
        <View style={styles.field}>
          <Field
            label={gender === 'MIXED' ? t('Classement de la joueuse') : t('Votre classement')}
            value={q.a ?? ''}
            onChangeText={(a) => set({ a })}
            keyboardType="number-pad"
            placeholder={t('vide = non classé')}
          />
        </View>
        <View style={styles.field}>
          <Field
            label={gender === 'MIXED' ? t('Classement du joueur') : t('Classement du partenaire')}
            value={q.b ?? ''}
            onChangeText={(b) => set({ b })}
            keyboardType="number-pad"
            placeholder={t('vide = non classé')}
          />
        </View>
      </View>
      <Text style={styles.result}>{open.join(' · ')}</Text>
      <Text style={site.p}>
        Un joueur classé dans le top interdit d'une catégorie ne peut pas y entrer, même avec un
        partenaire moins bien classé.
      </Text>

      <Text style={site.h2}>Place visée</Text>
      <Text style={site.p}>
        Écart entre vos points et ceux du classement visé : le résultat qui suffit dans chaque
        catégorie.
      </Text>
      <View style={site.row}>
        <View style={styles.field}>
          <Field
            label={t('Points manquants')}
            value={q.pts ?? ''}
            onChangeText={(pts) => set({ pts })}
            keyboardType="number-pad"
          />
        </View>
        <View style={styles.field}>
          <Field
            label={t('Paires dans le tableau')}
            value={q.pairs ?? '16'}
            onChangeText={(p) => set({ pairs: p })}
            keyboardType="number-pad"
          />
        </View>
      </View>
      {options
        .filter((o) => open.includes(o.category))
        .map((o) => (
          <Text key={o.category} style={styles.line}>
            {t('{category} : {place} ({points} pts)', {
              category: o.category,
              place:
                o.place === 1
                  ? t('vainqueur')
                  : t('{rank} place', { rank: ordinal(t.locale, o.place) }),
              points: o.points,
            })}
          </Text>
        ))}
      {missing > 0 && !options.length ? (
        <Text style={styles.line}>Aucun résultat unique ne suffit : il en faudra plusieurs.</Text>
      ) : null}
      <Text style={site.p}>
        Estimation sur un seul résultat : le classement FFT retient vos meilleurs résultats sur 12
        mois.
      </Text>
      <Link href="/outils/bareme" style={site.p}>
        Points de chaque place : barème complet →
      </Link>
    </SitePage>
  )
}

const styles = StyleSheet.create({
  field: { minWidth: 200 },
  result: { fontFamily: fonts.monoBold, fontSize: 18, color: colors.encre, marginVertical: 8 },
  line: { fontFamily: fonts.monoMedium, fontSize: 14, color: colors.encre, paddingVertical: 3 },
})
