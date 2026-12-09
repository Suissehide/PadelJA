// Minuteurs de l'hôte (navigateur, React Native ou Node) : le paquet est compilé sans bibliothèque DOM ni Node.
declare function setTimeout(cb: () => void, ms: number): number
declare function clearTimeout(id: number): void

/** Geste reçu d'un bouton Bluetooth à un seul bouton (PJA-108). */
export type RemoteAction = 'a' | 'b' | 'undo'

/**
 * Décode les appuis d'un bouton unique : un clic = point pour la gauche, double-clic = point pour la droite,
 * appui long = annuler le dernier point. `down`/`up` à brancher sur les événements clavier du bouton (HID).
 */
export function createRemoteDecoder(
  onAction: (a: RemoteAction) => void,
  { doubleMs = 350, longMs = 600 } = {},
) {
  let pressedAt: number | null = null
  let pending: number | null = null
  let longTimer: number | null = null
  let longFired = false
  return {
    down() {
      if (pressedAt !== null) return // répétition automatique de la touche tenue
      pressedAt = Date.now()
      longFired = false
      longTimer = setTimeout(() => {
        longFired = true
        if (pending) clearTimeout(pending)
        pending = null
        onAction('undo')
      }, longMs)
    },
    up() {
      if (pressedAt === null) return
      pressedAt = null
      if (longTimer) clearTimeout(longTimer)
      if (longFired) return
      if (pending) {
        clearTimeout(pending)
        pending = null
        onAction('b')
        return
      }
      pending = setTimeout(() => {
        pending = null
        onAction('a')
      }, doubleMs)
    },
    dispose() {
      if (pending) clearTimeout(pending)
      if (longTimer) clearTimeout(longTimer)
    },
  }
}
