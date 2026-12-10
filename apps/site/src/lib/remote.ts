import { createRemoteDecoder, type RemoteAction } from '@padelja/shared'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'

// Touches envoyées par les boutons Bluetooth vendus comme télécommandes (mode clavier HID)
const SINGLE = [
  'Enter',
  ' ',
  'AudioVolumeUp',
  'AudioVolumeDown',
  'MediaPlayPause',
  'MediaTrackNext',
]
const DIRECT: Record<string, RemoteAction> = {
  ArrowLeft: 'a',
  '1': 'a',
  ArrowRight: 'b',
  '2': 'b',
  Backspace: 'undo',
}

/**
 * Saisie au bouton Bluetooth (PJA-108), sur le web : bouton unique (clic, double-clic, appui long) ou
 * un bouton par équipe (gauche, droite, retour). Vibre à chaque point pris en compte.
 * ponytail: web seulement ; l'app native lira les boutons et la montre avec un module natif (voir PJA-111).
 */
export function useRemoteButton(enabled: boolean, onAction: (a: RemoteAction) => void) {
  const handler = useRef(onAction)
  handler.current = onAction
  useEffect(() => {
    if (!enabled || Platform.OS !== 'web') return
    const fire = (a: RemoteAction) => {
      navigator.vibrate?.(a === 'undo' ? [40, 60, 40] : 30)
      handler.current(a)
    }
    const decoder = createRemoteDecoder(fire)
    const typing = (e: KeyboardEvent) =>
      e.target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      const direct = DIRECT[e.key]
      if (direct) {
        e.preventDefault()
        if (!e.repeat) fire(direct)
      } else if (SINGLE.includes(e.key)) {
        e.preventDefault()
        decoder.down()
      }
    }
    const up = (e: KeyboardEvent) => {
      if (!typing(e) && SINGLE.includes(e.key)) decoder.up()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      decoder.dispose()
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [enabled])
}
