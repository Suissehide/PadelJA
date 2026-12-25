import { Banner } from '@padelja/design-system'
import { router, useSegments } from 'expo-router'
import { useEffect, useState } from 'react'
import { useT } from '@/lib/i18n'
import { useInstall } from '@/lib/install'
import { INSTALL_BANNER_CLOSED, storage } from '@/lib/storage'

/** Fermé : on ne le remontre qu'au bout de 30 jours. */
const QUIET_MS = 30 * 24 * 3600 * 1000
/** Écrans affichés sur un écran de club, imprimés ou intégrés ailleurs, et la page d'installation elle-même. */
const HIDDEN = new Set(['installer', 'tv', 'widget', 'ecrans', 'affiche', 'impression'])

/**
 * Bandeau du bas de l'app web : « Installer » ouvre l'invite du navigateur (Chrome, Edge,
 * Android) ; sur iPhone et iPad, « Comment ? » mène à la marche à suivre (/installer).
 * Rien sur les apps natives, une fois l'app installée, ni dans une page intégrée en iframe.
 */
export function InstallBanner() {
  const t = useT()
  const { state, install } = useInstall()
  const route = useSegments()[0] ?? ''
  const [closed, setClosed] = useState(true)
  useEffect(() => {
    storage.get(INSTALL_BANNER_CLOSED).then((at) => {
      setClosed(!!at && Date.now() - Number(at) < QUIET_MS)
    })
  }, [])
  if (closed || HIDDEN.has(route) || (state !== 'prompt' && state !== 'ios')) return null
  if (typeof window !== 'undefined' && window.self !== window.top) return null
  const close = () => {
    setClosed(true)
    storage.set(INSTALL_BANNER_CLOSED, String(Date.now()))
  }
  return (
    <Banner
      tone="encre"
      text={t('install.banner')}
      action={state === 'prompt' ? t('install.bannerAction') : t('install.bannerHow')}
      onPress={() => (state === 'prompt' ? install() : router.push('/installer'))}
      onClose={close}
    />
  )
}
