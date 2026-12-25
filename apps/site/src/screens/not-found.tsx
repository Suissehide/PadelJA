'use client'

import { OffCourt } from '@padelja/design-system'
import { usePathname } from 'expo-router'
import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Hero, SiteButton, SitePage, useSiteWidth } from '@/components/Site'
import { useT } from '@/i18n'

/** Adresse inconnue du site vitrine : même ouverture que les autres pages, et deux chemins de sortie. */
export default function NotFoundPage() {
  const t = useT()
  // Adresse inconnue au rendu d'avance : ajoutée une fois dans le navigateur (hydratation identique)
  const pathname = usePathname()
  const [path, setPath] = useState('')
  useEffect(() => setPath(pathname), [pathname])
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
        kicker={path ? t('Erreur 404 · {path}', { path }) : '404'}
        title="Balle hors piste."
        lead="Cette adresse ne mène à aucune page de Padel JA. Le lien a peut-être été mal copié, ou la page a changé de place."
        aside={
          <OffCourt
            width={narrow ? 300 : 520}
            label={t('Une balle sortie de la piste par-dessus la vitre du fond')}
          />
        }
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
