import {
  Armchair,
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Ban,
  Bell,
  BellOff,
  Building2,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleUserRound,
  Coffee,
  Copy,
  CreditCard,
  Delete,
  DoorOpen,
  Download,
  Ellipsis,
  Globe,
  House,
  Info,
  LayoutGrid,
  Link2,
  ListChecks,
  ListOrdered,
  Lock,
  LockOpen,
  type LucideIcon,
  Menu as MenuIcon,
  MessageCircle,
  Minus,
  Palette as PaletteIcon,
  Pencil,
  Plus,
  QrCode,
  Redo2,
  Search,
  Share,
  Share2,
  SquarePlus,
  Star,
  Trash2,
  TriangleAlert,
  Trophy,
  Tv,
  Undo2,
  Upload,
  User,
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
  Bell,
  BellOff,
  Building2,
  CalendarDays,
  ChartColumn,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  CircleUserRound,
  Coffee,
  Copy,
  CreditCard,
  Delete,
  DoorOpen,
  Download,
  Ellipsis,
  Globe,
  House,
  Info,
  LayoutGrid,
  Link2,
  ListChecks,
  ListOrdered,
  Lock,
  LockOpen,
  MenuIcon,
  MessageCircle,
  Minus,
  PaletteIcon,
  Pencil,
  Plus,
  QrCode,
  Redo2,
  Search,
  Share,
  Share2,
  SquarePlus,
  Star,
  Trash2,
  TriangleAlert,
  Trophy,
  Tv,
  Undo2,
  Upload,
  User,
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
    <Glyph size={size} color={color ?? c.encre} strokeWidth={strokeWidth} fill={fill ?? 'none'} />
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
