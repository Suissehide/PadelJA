import { Button, Field } from '@padelja/design-system'
import { tournamentCodeSchema } from '@padelja/shared'
import { Link, router } from 'expo-router'
import Head from 'expo-router/head'
import { useState } from 'react'
import { Text, View } from 'react-native'
import { cta, SitePage, site } from './Site'

const FEATURES = [
  [
    'IMPORT ET EXPORT MOJA',
    'Les paires arrivent de MOJA, le classement final y retourne sans ressaisie.',
  ],
  [
    'PLANNING DES PISTES',
    'Grille pistes × heures, retards absorbés, convocations renvoyées en un geste.',
  ],
  [
    'MARCHE HORS LIGNE',
    'Les scores se saisissent même sans réseau et se synchronisent tout seuls.',
  ],
] as const

/** Accueil du site vitrine (PJA-66), servi sur le web aux visiteurs non connectés. */
export function Landing() {
  const [code, setCode] = useState('')
  const valid = tournamentCodeSchema.safeParse(code.toUpperCase()).success
  return (
    <SitePage
      page="accueil"
      title="Logiciel de tournoi de padel pour juges-arbitres et clubs"
      description="Padel JA gère ton tournoi de padel FFT de l'import MOJA au classement : tableaux, poules, planning des pistes, convocations, scores en direct, même hors ligne. Gratuit le jour J."
    >
      <Head>
        <script type="application/ld+json">
          {JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'SoftwareApplication',
            name: 'Padel JA',
            applicationCategory: 'SportsApplication',
            operatingSystem: 'iOS, Android, Web',
            offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
          })}
        </script>
      </Head>
      <Text style={site.kicker}>POUR LES JUGES-ARBITRES ET LES CLUBS DE PADEL</Text>
      <Text style={site.hero}>Ton tournoi, de l'import MOJA au classement.</Text>
      <View style={site.actions}>
        <Button
          label="Créer un tournoi gratuit"
          arrow
          onPress={() => cta('accueil', '/connexion')}
        />
        <Link href="/jap" style={site.p}>
          Voir comment ça marche
        </Link>
      </View>
      <View style={site.row}>
        {FEATURES.map(([title, text]) => (
          <View key={title} style={site.card}>
            <Text style={site.h2}>{title}</Text>
            <Text style={site.p}>{text}</Text>
          </View>
        ))}
      </View>
      <View style={site.card}>
        <Text style={site.h2}>Outils gratuits sans compte</Text>
        <View style={site.actions}>
          <Link href="/outils/tableau" style={site.p}>
            Calculateur de tableau →
          </Link>
          <Link href="/outils/bareme" style={site.p}>
            Barème de points FFT →
          </Link>
        </View>
      </View>
      <View style={site.card}>
        <Text style={site.h2}>Joueur ? Suis ton tournoi</Text>
        <View style={site.actions}>
          <View style={{ minWidth: 220 }}>
            <Field
              label="Code du tournoi"
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
            />
          </View>
          <Button
            label="Voir le tournoi"
            variant="contour"
            disabled={!valid}
            onPress={() =>
              router.push({ pathname: '/t/[code]', params: { code: code.toUpperCase() } })
            }
          />
        </View>
      </View>
    </SitePage>
  )
}
