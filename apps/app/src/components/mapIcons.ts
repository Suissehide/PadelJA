import { Armchair, Coffee, DoorOpen, type LucideIcon, Tv } from '@padelja/design-system'
import type { MapItemKind } from '@padelja/shared'

/** Icône Lucide des éléments du plan du club ; les autres gardent leurs lettres (JA, V). */
export const MAP_ICONS: Partial<Record<MapItemKind, LucideIcon>> = {
  ENTRANCE: DoorOpen,
  BAR: Coffee,
  TV: Tv,
  STAND: Armchair,
}
