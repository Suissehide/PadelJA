import {
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Delete,
  DoorOpen,
  Ellipsis,
  LayoutGrid,
  ListOrdered,
  Lock,
  LockOpen,
  type LucideIcon,
  Menu as MenuIcon,
  Minus,
  Plus,
  Redo2,
  Star,
  TriangleAlert,
  Tv,
  Undo2,
  X,
} from 'lucide-react-native'
import { useTheme } from './theme'

export type { LucideIcon }
/** Icônes Lucide du design system : on les importe d'ici, jamais d'émoji ni de symbole texte. */
export {
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Delete,
  DoorOpen,
  Ellipsis,
  LayoutGrid,
  ListOrdered,
  Lock,
  LockOpen,
  MenuIcon,
  Minus,
  Plus,
  Redo2,
  Star,
  TriangleAlert,
  Tv,
  Undo2,
  X,
}

/**
 * Icône Lucide au trait du design system (2,25 px, angles arrondis), à la couleur de l'encre
 * par défaut. Taille 16 dans le texte courant, 14 dans les pastilles, 18 dans les boutons.
 */
export function Icon({
  icon: Glyph,
  size = 16,
  color,
  strokeWidth = 2.25,
  fill,
}: {
  icon: LucideIcon
  size?: number
  color?: string
  strokeWidth?: number
  /** Remplit la forme (étoile du terrain central). */
  fill?: string
}) {
  const c = useTheme()
  return (
    <Glyph
      size={size}
      color={color ?? c.encre}
      strokeWidth={strokeWidth}
      fill={fill ?? 'none'}
      accessible={false}
    />
  )
}

/** Anciens symboles texte des boutons carrés (« ↑ », « ✕ »…) et leur icône Lucide. */
export const GLYPH_ICONS: Record<string, LucideIcon> = {
  '↑': ChevronUp,
  '↓': ChevronDown,
  '✕': X,
  '↶': Undo2,
  '↷': Redo2,
  '✓': Check,
  '←': ArrowLeft,
  '→': ArrowRight,
  '↗': ArrowUpRight,
  '▾': ChevronDown,
  '−': Minus,
  '+': Plus,
}
