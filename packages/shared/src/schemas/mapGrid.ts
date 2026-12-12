/** Taille du plan du club : 12 × 8 cases par défaut, réglable par le club entre ces bornes. */
export const MAP_COLS = 12
export const MAP_ROWS = 8
/** 4 cases au moins dans chaque sens : une piste (4 × 2) y tient toujours, couchée ou debout. */
export const MAP_LIMITS = {
  cols: { min: 4, max: 30 },
  rows: { min: 4, max: 20 },
} as const
export type MapSize = { cols: number; rows: number }
export const MAP_DEFAULT_SIZE: MapSize = { cols: MAP_COLS, rows: MAP_ROWS }
