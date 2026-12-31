import { useEffect, useState } from 'react'
import { Platform } from 'react-native'

/**
 * Installation de l'app web (PWA) depuis le navigateur. Chrome, Edge et Android envoient
 * `beforeinstallprompt` une seule fois, au chargement : on le garde dès l'import de ce module
 * (chargé par la mise en page racine) pour l'offrir plus tard au bouton « Installer l'app ».
 * Safari (iPhone, iPad) n'a pas d'invite : on y explique « Partager » puis « Sur l'écran d'accueil ».
 */
type PromptEvent = Event & {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallState =
  /** Ouverte depuis l'icône de l'écran d'accueil ou du bureau */
  | 'installed'
  /** Le navigateur propose l'installation : un clic suffit */
  | 'prompt'
  /** iPhone ou iPad : ajout manuel par le menu Partager */
  | 'ios'
  /** Navigateur sans installation possible (ou déjà installée sans qu'on le sache) */
  | 'unsupported'
  /** App native (iOS, Android) : rien à installer */
  | 'native'

let deferred: PromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => {
  for (const l of listeners) l()
}

if (Platform.OS === 'web' && typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    // Pas de mini-barre automatique : l'app montre son propre bouton
    e.preventDefault()
    deferred = e as PromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    installed = true
    notify()
  })
}

export function standalone() {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** iPhone, iPad (y compris l'iPad qui se dit Mac) : tous les navigateurs y passent par Safari. */
export function ios() {
  if (typeof navigator === 'undefined') return false
  return (
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

function current(): InstallState {
  if (Platform.OS !== 'web') return 'native'
  if (installed || standalone()) return 'installed'
  if (deferred) return 'prompt'
  if (ios()) return 'ios'
  return 'unsupported'
}

/** État de l'installation et action du bouton ; `install()` rend true si l'utilisateur accepte. */
export function useInstall() {
  const [state, setState] = useState<InstallState>(current)
  useEffect(() => {
    const update = () => setState(current())
    listeners.add(update)
    update()
    return () => {
      listeners.delete(update)
    }
  }, [])
  const install = async () => {
    const e = deferred
    if (!e) return false
    await e.prompt()
    const { outcome } = await e.userChoice
    // L'invite ne sert qu'une fois
    deferred = null
    notify()
    return outcome === 'accepted'
  }
  return { state, install }
}

/** Liens des stores, figés au build ; vides tant que les apps natives ne sont pas publiées. */
export const APP_STORE_URL = process.env.EXPO_PUBLIC_APP_STORE_URL || ''
export const PLAY_STORE_URL = process.env.EXPO_PUBLIC_PLAY_STORE_URL || ''
