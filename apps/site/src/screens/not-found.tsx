'use client'

import { OffCourt } from '@padelja/design-system'
import { usePathname } from 'expo-router'
import { View } from 'react-native'
import { Hero, SiteButton, SitePage, useSiteWidth } from '@/components/Site'

/** Adresse inconnue du site vitrine : même ouverture que les autres pages, et deux chemins de sortie. */
export default function NotFoundPage() {
  const path = usePathname()
  const { narrow } = useSiteWidth()
  return (
    <SitePage
      page="404"
      bleed
      ctaBand={false}
      title="Page introuvable"
      description="Cette adresse ne mène à aucune page de Padel JA."
    >
      <Hero
        kicker={`Erreur 404 · ${path}`}
        title="Balle hors piste."
        lead="Cette adresse ne mène à aucune page de Padel JA. Le lien a peut-être été mal copié, ou la page a changé de place."
        aside={<OffCourt width={narrow ? 280 : 460} />}
      >
        <View style={{ flexDirection: narrow ? 'column' : 'row', gap: 12, marginTop: 8 }}>
          <SiteButton label="Retour à l'accueil" href="/" event="404-accueil" />
          <SiteButton
            label="Chercher un tournoi"
            href="/tournois"
            tone="contour"
            event="404-tournois"
          />
        </View>
      </Hero>
    </SitePage>
  )
}
