import { z } from 'zod'
import { MAP_DEFAULT_SIZE, MAP_LIMITS, type MapSize } from './mapGrid'
import { courtSchema } from './models'

/** Éléments du club posés sur le plan, chacun une seule fois : ils aident à se repérer. */
export const mapItemKindSchema = z.enum(['JA', 'ENTRANCE', 'BAR', 'TV', 'LOCKERS', 'STAND'])
export type MapItemKind = z.infer<typeof mapItemKindSchema>

export const MAP_ITEMS: Record<
  MapItemKind,
  {
    label: string /** Lettres de repli quand l'élément n'a pas d'icône Lucide. */
    short: string
    w: number
    h: number
  }
> = {
  JA: { label: 'Table JA', short: 'JA', w: 2, h: 1 },
  ENTRANCE: { label: 'Entrée', short: 'E', w: 1, h: 1 },
  BAR: { label: 'Buvette', short: 'B', w: 2, h: 1 },
  TV: { label: 'TV', short: 'TV', w: 1, h: 1 },
  LOCKERS: { label: 'Vestiaires', short: 'V', w: 1, h: 1 },
  STAND: { label: 'Tribune', short: 'T', w: 4, h: 1 },
}

export const mapItemSchema = z.object({
  kind: mapItemKindSchema,
  x: z
    .number()
    .int()
    .min(0)
    .max(MAP_LIMITS.cols.max - 1),
  y: z
    .number()
    .int()
    .min(0)
    .max(MAP_LIMITS.rows.max - 1),
  vertical: z.boolean().default(false),
})
export type MapItem = z.infer<typeof mapItemSchema>

/** Cases occupées : une piste fait 4 × 2 (2 × 4 verticale), un élément sa taille propre. */
export function footprint(p: { kind?: MapItemKind; vertical: boolean }) {
  const { w, h } = p.kind ? MAP_ITEMS[p.kind] : { w: 4, h: 2 }
  return p.vertical ? { w: h, h: w } : { w, h }
}

type Piece = { key: string; x: number; y: number; vertical: boolean; kind?: MapItemKind }
/** Dans la grille (12 × 8 si la taille n'est pas donnée) ? */
export const fits = (p: Piece, size: MapSize = MAP_DEFAULT_SIZE) => {
  const { w, h } = footprint(p)
  return p.x >= 0 && p.y >= 0 && p.x + w <= size.cols && p.y + h <= size.rows
}
/** Pièces que `p` chevaucherait. */
export function overlaps(p: Piece, others: Piece[]) {
  const a = footprint(p)
  return others.filter((o) => {
    if (o.key === p.key) return false
    const b = footprint(o)
    return p.x < o.x + b.w && o.x < p.x + a.w && p.y < o.y + b.h && o.y < p.y + a.h
  })
}

const colsSchema = z.number().int().min(MAP_LIMITS.cols.min).max(MAP_LIMITS.cols.max)
const rowsSchema = z.number().int().min(MAP_LIMITS.rows.min).max(MAP_LIMITS.rows.max)

export const clubMapSchema = z.object({
  /** Taille de la grille choisie par le club. */
  cols: colsSchema,
  rows: rowsSchema,
  courts: z.array(courtSchema),
  items: z.array(mapItemSchema),
})
export type ClubMap = z.infer<typeof clubMapSchema>

/** Le plan entier, enregistré d'un coup (annuler / rétablir côté app). Piste absente du plan : x et y à null. */
export const saveClubMapSchema = z.object({
  /** Absentes : la taille enregistrée ne change pas. */
  cols: colsSchema.optional(),
  rows: rowsSchema.optional(),
  courts: z.array(
    z.object({
      id: z.string(),
      mapX: courtSchema.shape.mapX,
      mapY: courtSchema.shape.mapY,
      mapVertical: z.boolean(),
    }),
  ),
  items: z
    .array(mapItemSchema)
    .refine((items) => new Set(items.map((i) => i.kind)).size === items.length, {
      message: 'Chaque élément ne se pose qu’une fois',
    }),
})
export type SaveClubMap = z.infer<typeof saveClubMapSchema>
