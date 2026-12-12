import { Button } from '@padelja/design-system'
import { useDesktop } from '@/components/WebShell'

/**
 * Bouton « Retour » en bas d'écran : seulement sur téléphone, où il n'y a pas de menu latéral.
 * Sur bureau, le menu bleu suffit pour naviguer.
 */
export function BackButton({ label = 'Retour', onPress }: { label?: string; onPress: () => void }) {
  const desktop = useDesktop()
  if (desktop) return null
  return <Button label={label} variant="discret" onPress={onPress} />
}
