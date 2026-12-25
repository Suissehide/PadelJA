import {
  Button,
  Check,
  Choices,
  colors,
  Dialog,
  ErrorText,
  Field,
  fonts,
  Icon,
  IconButton,
  Redo2,
  Stepper,
  Switch,
  Undo2,
} from '@padelja/design-system'
import {
  type Court,
  fits,
  footprint,
  MAP_ITEMS,
  MAP_LIMITS,
  type MapItem,
  type MapItemKind,
  type MapSize,
  mapItemKindSchema,
  overlaps,
} from '@padelja/shared'
import { type ComponentRef, type ReactNode, useCallback, useEffect, useRef, useState } from 'react'
import {
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from 'react-native'
import { api, errorMessage } from '@/lib/api'
import { localeTag, tr } from '@/lib/i18n'
import { PlanBoard, PlanCourt, PlanItem } from './ClubPlan'
import { MAP_ICONS } from './mapIcons'

type Pos = { x: number; y: number; vertical: boolean }
/** Le plan entier, taille de la grille comprise : annuler / rétablir couvre aussi l'agrandissement. */
type Plan = MapSize & { courts: Record<string, Pos | null>; items: MapItem[] }
type Piece = Pos & { key: string; kind?: MapItemKind }
type Drag = Piece & { px: number; py: number; ox: number; oy: number; fromGrid: boolean }
type Selected = { court: string } | { item: MapItemKind } | null
type Status = 'saved' | 'dirty' | 'saving' | 'error'

const ZOOMS = [0.75, 1, 1.25, 1.5]
const KINDS = mapItemKindSchema.options

/** Pièces posées du plan (pistes puis éléments), dans le format des contrôles de collision. */
const piecesOf = (plan: Plan): Piece[] => [
  ...Object.entries(plan.courts).flatMap(([key, p]) => (p ? [{ key, ...p }] : [])),
  ...plan.items.map((i) => ({ ...i, key: i.kind })),
]

/** Pose une pièce (nouvelle ou déplacée) ; null si elle sort ou chevauche. */
const placed = (plan: Plan, piece: Piece): Plan | null => {
  if (!fits(piece, plan) || overlaps(piece, piecesOf(plan)).length) return null
  const pos = { x: piece.x, y: piece.y, vertical: piece.vertical }
  return piece.kind
    ? {
        ...plan,
        items: [...plan.items.filter((i) => i.kind !== piece.kind), { kind: piece.kind, ...pos }],
      }
    : { ...plan, courts: { ...plan.courts, [piece.key]: pos } }
}
const removed = (plan: Plan, key: string, kind?: MapItemKind): Plan =>
  kind
    ? { ...plan, items: plan.items.filter((i) => i.kind !== kind) }
    : { ...plan, courts: { ...plan.courts, [key]: null } }

/** Première place libre, en gardant une case d'écart si possible (placement auto, duplication). */
function freeSpot(base: Omit<Piece, 'x' | 'y'>, pieces: Piece[], size: MapSize): Pos | null {
  for (const margin of [1, 0])
    for (const vertical of [base.vertical, !base.vertical])
      for (let y = margin; y < size.rows; y++)
        for (let x = margin; x < size.cols; x++) {
          const p = { ...base, x, y, vertical }
          if (!fits(p, size)) continue
          const a = footprint(p)
          const clear = pieces.every((o) => {
            if (o.key === p.key) return true
            const b = footprint(o)
            return (
              x + a.w + margin <= o.x ||
              o.x + b.w + margin <= x ||
              y + a.h + margin <= o.y ||
              o.y + b.h + margin <= y
            )
          })
          if (clear) return { x, y, vertical }
        }
  return null
}

/**
 * Change la taille de la grille. En réduisant, une pièce qui dépasse est ramenée contre le nouveau
 * bord si la place est libre, sinon posée à la première place libre, sinon retirée du plan
 * (une piste revient dans la liste). Renvoie aussi les pièces déplacées et retirées.
 */
function resized(plan: Plan, size: MapSize) {
  let next: Plan = { ...plan, ...size }
  const moved: Piece[] = []
  const dropped: Piece[] = []
  const all = piecesOf(plan)
  // On repart des pièces qui tiennent encore, puis on recase les autres une à une
  for (const p of all) if (!fits(p, size)) next = removed(next, p.key, p.kind)
  for (const p of all) {
    if (fits(p, size)) continue
    const { w, h } = footprint(p)
    const pushed = { ...p, x: Math.min(p.x, size.cols - w), y: Math.min(p.y, size.rows - h) }
    const spot = placed(next, pushed)
      ? pushed
      : (() => {
          const free = freeSpot(p, piecesOf(next), size)
          return free && { ...p, ...free }
        })()
    const after = spot && placed(next, spot)
    if (after) {
      next = after
      moved.push(p)
    } else dropped.push(p)
  }
  return { plan: next, moved, dropped }
}

/**
 * Plan du club en glisser-déposer : les pistes et les éléments du club se glissent depuis la liste
 * sur la grille (12 × 8 par défaut, agrandie ou réduite par le club), se déplacent, pivotent et se
 * retirent. Une pose qui chevauche est refusée.
 * Annuler / rétablir sur tout le plan, enregistré automatiquement d'un coup.
 */
export function ClubMapEditor({
  clubId,
  clubName,
  desktop,
}: {
  clubId: string
  clubName: string
  desktop: boolean
}) {
  const [courts, setCourts] = useState<Court[]>([])
  const [plan, setPlan] = useState<Plan>({ cols: 12, rows: 8, courts: {}, items: [] })
  const [past, setPast] = useState<Plan[]>([])
  const [future, setFuture] = useState<Plan[]>([])
  const [status, setStatus] = useState<Status>('saved')
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [selected, setSelected] = useState<Selected>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [zoom, setZoom] = useState(1)
  const [width, setWidth] = useState(600)
  const [toast, setToast] = useState<{ text: string; undo: Plan } | null>(null)
  const [preview, setPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const cell = Math.max(20, Math.floor(((width - 64) / plan.cols) * zoom))
  const number = (id: string) => courts.findIndex((c) => c.id === id) + 1
  const label = (p: { key: string; kind?: MapItemKind }) =>
    p.kind ? tr(`map.${p.kind}`) : `P${number(p.key)}`

  // Dernières valeurs pour les gestes et le clavier, créés une seule fois
  const live = useRef({ plan, cell, drag, selected })
  live.current = { plan, cell, drag, selected }
  const grid = useRef<ComponentRef<typeof View>>(null)
  const root = useRef<ComponentRef<typeof View>>(null)
  const at = useRef({ grid: { x: 0, y: 0 }, root: { x: 0, y: 0 } })
  const measure = () => {
    grid.current?.measureInWindow((x, y) => {
      at.current.grid = { x, y }
    })
    root.current?.measureInWindow((x, y) => {
      at.current.root = { x, y }
    })
  }

  const load = useCallback(async () => {
    const { data, error: failure } = await api.GET('/clubs/{clubId}/map', {
      params: { path: { clubId } },
    })
    if (!data) return setError(errorMessage(failure))
    setCourts(data.courts)
    // Un ancien placement qui ne tient plus (pistes passées à 4 × 2) revient dans la liste
    const placed: Piece[] = data.items.map((i) => ({ ...i, key: i.kind }))
    const next: Plan = { cols: data.cols, rows: data.rows, courts: {}, items: data.items }
    for (const c of data.courts) {
      const p = { key: c.id, x: c.mapX ?? -1, y: c.mapY ?? -1, vertical: c.mapVertical }
      const ok = c.mapX !== null && c.mapY !== null && fits(p, next) && !overlaps(p, placed).length
      next.courts[c.id] = ok ? { x: p.x, y: p.y, vertical: p.vertical } : null
      if (ok) placed.push(p)
    }
    setPlan(next)
  }, [clubId])
  useEffect(() => {
    load()
  }, [load])

  // Enregistrement groupé : une rafale de gestes = un seul envoi
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const save = useCallback(
    (next: Plan) => {
      setStatus('dirty')
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(async () => {
        setStatus('saving')
        const { error: failure } = await api.PUT('/clubs/{clubId}/map', {
          params: { path: { clubId } },
          body: {
            cols: next.cols,
            rows: next.rows,
            courts: Object.entries(next.courts).map(([id, p]) => ({
              id,
              mapX: p?.x ?? null,
              mapY: p?.y ?? null,
              mapVertical: p?.vertical ?? false,
            })),
            items: next.items,
          },
        })
        setStatus(failure ? 'error' : 'saved')
        if (failure) setError(errorMessage(failure))
        else setSavedAt(new Date())
      }, 500)
    },
    [clubId],
  )

  const commit = useCallback(
    (next: Plan, text?: string) => {
      const before = live.current.plan
      setPast((p) => [...p.slice(-49), before])
      setFuture([])
      setPlan(next)
      save(next)
      setError(null)
      setToast(text ? { text, undo: before } : null)
    },
    [save],
  )
  const undo = useCallback(() => {
    setPast((p) => {
      const prev = p.at(-1)
      if (!prev) return p
      setFuture((f) => [live.current.plan, ...f])
      setPlan(prev)
      save(prev)
      return p.slice(0, -1)
    })
    setToast(null)
  }, [save])
  const redo = useCallback(() => {
    setFuture((f) => {
      const next = f[0]
      if (!next) return f
      setPast((p) => [...p, live.current.plan])
      setPlan(next)
      save(next)
      return f.slice(1)
    })
  }, [save])

  useEffect(() => {
    if (!toast) return
    const t = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(t)
  }, [toast])

  // Cible du glisser : case sous la pièce et refus éventuel
  const target = (d: Drag) => {
    const { grid: g } = at.current
    const x = Math.round((d.px - d.ox - g.x) / cell)
    const y = Math.round((d.py - d.oy - g.y) / cell)
    const inside =
      d.px >= g.x && d.py >= g.y && d.px <= g.x + plan.cols * cell && d.py <= g.y + plan.rows * cell
    const piece = { ...d, x, y }
    const hits = overlaps(piece, piecesOf(plan))
    return { inside, piece, ok: inside && fits(piece, plan) && !hits.length, hits }
  }
  const drop = (d: Drag) => {
    const { inside, piece } = target(d)
    if (!inside) return
    const next = placed(plan, piece)
    if (!next) return
    commit(
      next,
      d.fromGrid
        ? undefined
        : tr('clubMapEditor.surPlan', {
            kind: label(d),
            state: d.kind ? tr('clubMapEditor.pose') : tr('clubMapEditor.placee'),
          }),
    )
    setSelected(d.kind ? { item: d.kind } : { court: d.key })
  }

  const autoPlace = () => {
    let next = plan
    for (const c of courts.filter((c) => !plan.courts[c.id])) {
      const spot = freeSpot({ key: c.id, vertical: false }, piecesOf(next), next)
      if (spot) next = placed(next, { key: c.id, ...spot }) ?? next
    }
    commit(next, tr('clubMapEditor.pistesPlaceesAutomatiquement'))
  }
  const placeFree = (key: string, kind?: MapItemKind) => {
    const spot = freeSpot({ key, kind, vertical: false }, piecesOf(plan), plan)
    if (!spot) return setError(tr('clubMapEditor.plusPlaceLibreSur'))
    const next = placed(plan, { key, kind, ...spot })
    if (next)
      commit(
        next,
        tr('clubMapEditor.surPlan2', {
          kind: label({ key, kind }),
          state: kind ? tr('clubMapEditor.pose') : tr('clubMapEditor.placee'),
        }),
      )
    setSelected(kind ? { item: kind } : { court: key })
  }

  const resize = (size: MapSize) => {
    const { plan: next, moved, dropped } = resized(plan, size)
    const grid = tr('clubMapEditor.grille', { cols: size.cols, rows: size.rows })
    const names = (l: Piece[]) => l.map(label).join(', ')
    const text = dropped.length
      ? tr.n('clubMapEditor.retirePlanFautePlace', dropped.length, {
          grid,
          dropped: names(dropped),
        })
      : moved.length
        ? tr.n('clubMapEditor.deplacePourResterDans', moved.length, { grid, moved: names(moved) })
        : undefined
    commit(next, text)
    const chosen = selected && ('court' in selected ? selected.court : selected.item)
    if (dropped.some((p) => p.key === chosen)) setSelected(null)
  }

  const rotate = useCallback(
    (key: string, kind?: MapItemKind) => {
      const { plan } = live.current
      const p = piecesOf(plan).find((q) => q.key === key)
      if (!p) return
      const turned = { ...p, vertical: !p.vertical }
      const { w, h } = footprint(turned)
      const inGrid = {
        ...turned,
        x: Math.min(turned.x, plan.cols - w),
        y: Math.min(turned.y, plan.rows - h),
      }
      const next = placed(plan, inGrid)
      if (next) commit(next)
      else
        setError(
          tr('clubMapEditor.pasPlacePivoterIci', {
            court: kind ? tr(`map.${kind}`) : tr('clubMapEditor.piste'),
          }),
        )
    },
    [commit],
  )
  const remove = useCallback(
    (key: string, kind?: MapItemKind) => {
      commit(
        removed(live.current.plan, key, kind),
        kind
          ? tr('clubMapEditor.retirePlan', { label: tr(`map.${kind}`) })
          : tr('clubMapEditor.pRetireePlanElle', { key: number(key) }),
      )
      setSelected(null)
    },
    // biome-ignore lint/correctness/useExhaustiveDependencies: number lit la liste des pistes du rendu
    [commit, number],
  )
  const nudge = useCallback(
    (key: string, dx: number, dy: number) => {
      const p = piecesOf(live.current.plan).find((q) => q.key === key)
      const next = p && placed(live.current.plan, { ...p, x: p.x + dx, y: p.y + dy })
      if (next) commit(next)
    },
    [commit],
  )

  // Clavier (web) : flèches pour déplacer, R pour pivoter, Suppr pour retirer, Ctrl+Z / Ctrl+Maj+Z
  useEffect(() => {
    if (Platform.OS !== 'web') return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        return e.shiftKey ? redo() : undo()
      }
      const sel = live.current.selected
      if (!sel) return
      const key = 'court' in sel ? sel.court : sel.item
      const kind = 'item' in sel ? sel.item : undefined
      const move: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }
      if (move[e.key]) {
        e.preventDefault()
        nudge(key, ...(move[e.key] as [number, number]))
      } else if (e.key === 'r' || e.key === 'R') rotate(key, kind)
      else if (e.key === 'Delete' || e.key === 'Backspace') remove(key, kind)
      else if (e.key === 'Escape') setSelected(null)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [undo, redo, rotate, remove, nudge])

  async function patchCourt(c: Court, body: Partial<Pick<Court, 'name' | 'indoor' | 'active'>>) {
    const { data, error: failure } = await api.PATCH('/clubs/{clubId}/courts/{courtId}', {
      params: { path: { clubId, courtId: c.id } },
      body,
    })
    if (!data) return setError(errorMessage(failure))
    setCourts((l) => l.map((x) => (x.id === c.id ? data : x)))
  }
  const freeName = (base: string) => {
    const names = new Set(courts.map((c) => c.name))
    for (let i = courts.length + 1; ; i++) if (!names.has(`${base} ${i}`)) return `${base} ${i}`
  }
  async function createCourt(from?: Court) {
    const { data, error: failure } = await api.POST('/clubs/{clubId}/courts', {
      params: { path: { clubId } },
      body: {
        name: freeName('Piste'),
        indoor: from?.indoor ?? true,
        lighting: from?.lighting ?? true,
      },
    })
    if (!data) return setError(errorMessage(failure))
    setCourts((l) => [...l, data])
    const base = live.current.plan
    const next = { ...base, courts: { ...base.courts, [data.id]: null } }
    if (from) {
      const spot = freeSpot({ key: data.id, vertical: false }, piecesOf(next), next)
      const withCopy = spot && placed(next, { key: data.id, ...spot })
      commit(
        withCopy ?? next,
        tr('clubMapEditor.creee', {
          name: data.name,
          state: withCopy ? tr('clubMapEditor.placee2') : '',
        }),
      )
    } else setPlan(next)
    setSelected({ court: data.id })
  }

  const dragged = drag && target(drag)
  const pieces = piecesOf(plan)
  const unplaced = courts.filter((c) => !plan.courts[c.id])
  const sel = selected
  const selCourt = sel && 'court' in sel ? courts.find((c) => c.id === sel.court) : undefined
  const selItem = sel && 'item' in sel ? plan.items.find((i) => i.kind === sel.item) : undefined

  // Gestes : le glisser part d'une carte de la liste ou d'une pièce du plan
  const startDrag = (base: Omit<Piece, 'x' | 'y'>, fromGrid: boolean, px: number, py: number) => {
    measure()
    const { w, h } = footprint(base)
    const pos = piecesOf(live.current.plan).find((p) => p.key === base.key)
    const { grid: g } = at.current
    const ox = fromGrid && pos ? px - g.x - pos.x * live.current.cell : (w * live.current.cell) / 2
    const oy = fromGrid && pos ? py - g.y - pos.y * live.current.cell : (h * live.current.cell) / 2
    setDrag({ ...base, x: 0, y: 0, px, py, ox, oy, fromGrid })
  }

  const statusText = {
    saved: tr('clubMapEditor.enregistre'),
    dirty: tr('clubMapEditor.modificationsNonEnregistrees'),
    saving: tr('clubMapEditor.enregistrement'),
    error: tr('clubMapEditor.nonEnregistre'),
  }[status]

  const toolbar = (
    <View style={styles.toolbar}>
      <IconButton
        icon={Undo2}
        label={tr('common.cancel')}
        size={32}
        onPress={undo}
        disabled={!past.length}
      />
      <IconButton
        icon={Redo2}
        label={tr('ja.retablir')}
        size={32}
        onPress={redo}
        disabled={!future.length}
      />
      <View style={styles.gap} />
      <IconButton
        icon="−"
        label={tr('clubMapEditor.dezoomer')}
        size={32}
        onPress={() => setZoom(ZOOMS[Math.max(0, ZOOMS.indexOf(zoom) - 1)] ?? 1)}
        disabled={zoom === ZOOMS[0]}
      />
      <IconButton
        icon="+"
        label={tr('clubMapEditor.zoomer')}
        size={32}
        onPress={() => setZoom(ZOOMS[Math.min(ZOOMS.length - 1, ZOOMS.indexOf(zoom) + 1)] ?? 1)}
        disabled={zoom === ZOOMS.at(-1)}
      />
      <Text style={styles.meta}>{Math.round(zoom * 100)} %</Text>
      <View style={styles.gap} />
      <Stepper
        label={tr('clubMapEditor.colonnes')}
        value={plan.cols}
        min={MAP_LIMITS.cols.min}
        max={MAP_LIMITS.cols.max}
        onChange={(cols) => resize({ cols, rows: plan.rows })}
      />
      <Stepper
        label={tr('clubMapEditor.lignes')}
        value={plan.rows}
        min={MAP_LIMITS.rows.min}
        max={MAP_LIMITS.rows.max}
        onChange={(rows) => resize({ cols: plan.cols, rows })}
      />
      <View style={styles.grow} />
      <Text style={[styles.status, status === 'saved' ? styles.blue : styles.alert]}>
        {statusText}
      </Text>
      <Pressable accessibilityRole="button" onPress={() => setPreview(true)} style={styles.tvBtn}>
        <Text style={styles.tvBtnText}>{tr('clubMapEditor.apercuTv')}</Text>
      </Pressable>
    </View>
  )

  const list = (
    <View style={[styles.side, desktop && styles.sideLeft]}>
      <Text style={styles.band}>{tr('clubMapEditor.pistesPlacer', { n: unplaced.length })}</Text>
      {courts.map((c) => {
        const on = !!plan.courts[c.id]
        const moving = drag && !drag.fromGrid && drag.key === c.id
        return (
          <Draggable
            onPress={() => (on ? setSelected({ court: c.id }) : placeFree(c.id))}
            key={c.id}
            disabled={on}
            onStart={(px, py) => startDrag({ key: c.id, vertical: false }, false, px, py)}
            onMove={(px, py) => setDrag((d) => d && { ...d, px, py })}
            onEnd={() => {
              const d = live.current.drag
              if (d) drop(d)
              setDrag(null)
            }}
            onCancel={() => setDrag(null)}
          >
            <View
              accessibilityRole="button"
              accessibilityLabel={
                on
                  ? tr('clubMapEditor.pSurPlan', { id: number(c.id), name: c.name })
                  : tr('clubMapEditor.placerP', { id: number(c.id), name: c.name })
              }
              style={[
                styles.card,
                on && styles.cardDone,
                selCourt?.id === c.id && styles.cardSelected,
                moving && styles.cardMoving,
              ]}
            >
              {moving ? (
                <Text style={styles.movingText}>
                  {tr('clubMapEditor.pCoursDeplacement', { id: number(c.id) })}
                </Text>
              ) : null}
              {moving ? null : on ? null : <Text style={styles.handle}>⠿</Text>}
              <Text style={[styles.cardNumber, on && styles.grey, moving && styles.hiddenText]}>
                P{number(c.id)}
              </Text>
              <View style={[styles.grow, moving && styles.hiddenText]}>
                <Text style={styles.cardName} numberOfLines={1}>
                  {c.name}
                </Text>
                <Text style={styles.cardMeta}>
                  {on
                    ? tr('clubMapEditor.surPlan3')
                    : c.indoor
                      ? tr('clubMapEditor.interieur')
                      : tr('ja.exterieur')}
                </Text>
              </View>
              {on ? <Icon icon={Check} size={16} color={colors.piste} strokeWidth={2.75} /> : null}
            </View>
          </Draggable>
        )
      })}
      <Pressable accessibilityRole="button" onPress={() => createCourt()}>
        <Text style={styles.link}>{tr('clubMapEditor.creerPiste')}</Text>
      </Pressable>
      <Text style={[styles.band, styles.bandGap]}>{tr('clubMapEditor.elementsClub')}</Text>
      <View style={styles.items}>
        {KINDS.map((kind) => {
          const on = plan.items.some((i) => i.kind === kind)
          return (
            <Draggable
              onPress={() => (on ? setSelected({ item: kind }) : placeFree(kind, kind))}
              key={kind}
              disabled={on}
              style={styles.itemCell}
              onStart={(px, py) => startDrag({ key: kind, kind, vertical: false }, false, px, py)}
              onMove={(px, py) => setDrag((d) => d && { ...d, px, py })}
              onEnd={() => {
                const d = live.current.drag
                if (d) drop(d)
                setDrag(null)
              }}
              onCancel={() => setDrag(null)}
            >
              <View
                accessibilityRole="button"
                accessibilityLabel={
                  on
                    ? tr('clubMapEditor.surPlan4', { label: tr(`map.${kind}`) })
                    : tr('clubMapEditor.poser', { label: tr(`map.${kind}`) })
                }
                style={[styles.itemCard, on && styles.cardDone]}
              >
                <View style={[styles.itemIcon, on && styles.itemIconOff]}>
                  {MAP_ICONS[kind] ? (
                    <Icon icon={MAP_ICONS[kind]} size={15} color={colors.blanc} />
                  ) : (
                    <Text style={styles.itemIconText}>{MAP_ITEMS[kind].short}</Text>
                  )}
                </View>
                <Text style={[styles.itemName, on && styles.grey]} numberOfLines={1}>
                  {tr(`map.${kind}`)}
                </Text>
              </View>
            </Draggable>
          )
        })}
      </View>
      {desktop ? <Text style={styles.hint}>{tr('clubMapEditor.glisseCarteSurGrille')}</Text> : null}
    </View>
  )

  const board = (
    <View style={styles.center} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      <ScrollView horizontal contentContainerStyle={styles.boardWrap}>
        <ScrollView contentContainerStyle={styles.boardWrap}>
          <View
            ref={grid}
            onLayout={measure}
            style={[styles.grid, { width: plan.cols * cell + 4, height: plan.rows * cell + 4 }]}
          >
            <Pressable
              accessibilityLabel={tr('clubMapEditor.deselectionner')}
              onPress={() => setSelected(null)}
              style={StyleSheet.absoluteFill}
            >
              <GridLines cell={cell} size={plan} />
            </Pressable>
            {dragged?.inside ? (
              <>
                <View
                  pointerEvents="none"
                  style={[
                    styles.drop,
                    !dragged.ok && styles.dropBad,
                    {
                      left: dragged.piece.x * cell,
                      top: dragged.piece.y * cell,
                      ...sizeOf(dragged.piece, cell),
                    },
                  ]}
                />
                <Text
                  pointerEvents="none"
                  style={[
                    styles.dropLabel,
                    !dragged.ok && styles.dropLabelBad,
                    { left: Math.max(0, dragged.piece.x) * cell, top: dragged.piece.y * cell - 26 },
                  ]}
                  numberOfLines={1}
                >
                  {dragged.ok
                    ? tr('clubMapEditor.deposeIciColonnesLignes', {
                        value: dragged.piece.x + 1,
                        w: dragged.piece.x + footprint(dragged.piece).w,
                        y: dragged.piece.y + 1,
                        from: dragged.piece.y + footprint(dragged.piece).h,
                      })
                    : dragged.hits.length
                      ? tr('clubMapEditor.pasPlaceChevauche', {
                          others: dragged.hits.map(label).join(` ${tr('clubMapEditor.et')} `),
                        })
                      : tr('clubMapEditor.pasPlaceSortPlan')}
                </Text>
              </>
            ) : null}
            {pieces.map((p) => {
              const on = sel && ('court' in sel ? sel.court === p.key : sel.item === p.key)
              const hidden = drag?.fromGrid && drag.key === p.key
              const court = p.kind ? null : courts.find((c) => c.id === p.key)
              return (
                <Draggable
                  onPress={() => setSelected(p.kind ? { item: p.kind } : { court: p.key })}
                  key={p.key}
                  style={[
                    styles.piece,
                    { left: p.x * cell, top: p.y * cell, ...sizeOf(p, cell) },
                    hidden && styles.hidden,
                  ]}
                  onStart={(px, py) => {
                    setSelected(p.kind ? { item: p.kind } : { court: p.key })
                    startDrag({ key: p.key, kind: p.kind, vertical: p.vertical }, true, px, py)
                  }}
                  onMove={(px, py) => setDrag((d) => d && { ...d, px, py })}
                  onEnd={() => {
                    const d = live.current.drag
                    if (d) drop(d)
                    setDrag(null)
                  }}
                  onCancel={() => setDrag(null)}
                >
                  <View
                    accessibilityRole="button"
                    accessibilityLabel={tr('clubMapEditor.faireGlisser', { detail: label(p) })}
                  >
                    {p.kind ? (
                      <PlanItem item={p as MapItem} cell={cell} />
                    ) : (
                      <PlanCourt
                        number={number(p.key)}
                        caption={court?.name ?? ''}
                        vertical={p.vertical}
                        cell={cell}
                        tone={court && !court.active ? 'closed' : 'plan'}
                      />
                    )}
                  </View>
                  {on ? <Handles /> : null}
                </Draggable>
              )
            })}
            {!pieces.length && courts.length && !drag ? (
              <View pointerEvents="box-none" style={styles.empty}>
                <Text style={styles.emptyTitle}>{tr('clubMapEditor.tonPlanEstVide')}</Text>
                <Text style={styles.emptyText}>{tr('clubMapEditor.glissePisteDepuisListe')}</Text>
                <Pressable accessibilityRole="button" onPress={autoPlace} style={styles.autoBtn}>
                  <Text style={styles.autoText}>
                    {tr('clubMapEditor.placerAutomatiquement', {
                      courts:
                        courts.length > 1
                          ? tr('clubMapEditor.lesPistes', { n: courts.length })
                          : tr('clubMapEditor.piste2'),
                    })}
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        </ScrollView>
      </ScrollView>
      {toast ? (
        <View style={styles.toast}>
          <Text style={styles.toastText}>{toast.text}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              commit(toast.undo)
              setToast(null)
            }}
          >
            <Text style={styles.toastUndo}>{tr('common.cancel')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  )

  const allPlaced = courts.length > 0 && !unplaced.length
  const panel = (
    <View style={[styles.side, desktop && styles.sideRight]}>
      {selCourt ? (
        <CourtPanel
          key={selCourt.id}
          court={selCourt}
          number={number(selCourt.id)}
          onMap={!!plan.courts[selCourt.id]}
          onPatch={(body) => patchCourt(selCourt, body)}
          onRotate={() => rotate(selCourt.id)}
          onDuplicate={() => createCourt(selCourt)}
          onRemove={() => remove(selCourt.id)}
          onPlace={() => placeFree(selCourt.id)}
        />
      ) : selItem ? (
        <View style={styles.panel}>
          <Text style={styles.band}>{tr('clubMapEditor.elementSelectionne')}</Text>
          <Text style={styles.panelTitle}>{tr(`map.${selItem.kind}`)}</Text>
          <Text style={styles.meta}>
            {tr('clubMapEditor.cases', { w: footprint(selItem).w, from: footprint(selItem).h })}
          </Text>
          <View style={styles.row}>
            <PanelButton
              label={tr('clubMapEditor.pivoterR')}
              onPress={() => rotate(selItem.kind, selItem.kind)}
            />
          </View>
          <PanelButton
            label={tr('clubMapEditor.retirerPlanSuppr')}
            danger
            onPress={() => remove(selItem.kind, selItem.kind)}
          />
          <Text style={styles.note}>{tr('clubMapEditor.elementsAidentJoueursSe')}</Text>
        </View>
      ) : allPlaced ? (
        <View style={styles.panel}>
          <Text style={styles.band}>{tr('clubMapEditor.resume')}</Text>
          <SummaryRow
            label={tr('clubMapEditor.pistesPlacees')}
            value={`${courts.length} / ${courts.length}`}
          />
          <SummaryRow label={tr('clubMapEditor.elements')} value={String(plan.items.length)} />
          <SummaryRow
            label={tr('clubMapEditor.derniereModif')}
            value={
              savedAt
                ? savedAt.toLocaleTimeString(localeTag(), { hour: '2-digit', minute: '2-digit' })
                : '—'
            }
          />
        </View>
      ) : (
        <View style={styles.panel}>
          <Text style={styles.band}>{tr('clubMapEditor.selection')}</Text>
          <View style={styles.nothing}>
            <Text style={styles.nothingTitle}>{tr('clubMapEditor.rienSelectionne')}</Text>
            <Text style={styles.nothingText}>{tr('clubMapEditor.cliquePisteOuElement')}</Text>
          </View>
        </View>
      )}
      {allPlaced && !sel ? null : (
        <View style={styles.tvNote}>
          <Text style={styles.tvNoteKicker}>{tr('clubMapEditor.modeTv')}</Text>
          <Text style={styles.tvNoteText}>{tr('clubMapEditor.planAfficheSurTv')}</Text>
        </View>
      )}
    </View>
  )

  return (
    <View ref={root} style={styles.root} onLayout={measure}>
      {toolbar}
      {error ? (
        <View style={styles.errorRow}>
          <ErrorText>{error}</ErrorText>
        </View>
      ) : null}
      {desktop ? (
        <View style={styles.columns}>
          <ScrollView style={styles.leftScroll}>{list}</ScrollView>
          {board}
          <ScrollView style={styles.rightScroll} contentContainerStyle={styles.grow}>
            {panel}
          </ScrollView>
        </View>
      ) : (
        <ScrollView>
          {board}
          {list}
          {panel}
        </ScrollView>
      )}
      {drag ? (
        <View
          pointerEvents="none"
          style={[
            styles.ghost,
            {
              left: drag.px - at.current.root.x - drag.ox,
              top: drag.py - at.current.root.y - drag.oy,
            },
          ]}
        >
          {drag.kind ? (
            <PlanItem item={drag as MapItem} cell={cell} />
          ) : (
            <PlanCourt
              number={number(drag.key)}
              caption={courts.find((c) => c.id === drag.key)?.name ?? ''}
              vertical={drag.vertical}
              cell={cell}
            />
          )}
        </View>
      ) : null}
      <Dialog
        open={preview}
        title={tr('clubMapEditor.apercuTv2', { clubName })}
        onClose={() => setPreview(false)}
      >
        <View style={styles.preview}>
          <PlanBoard
            width={340}
            items={plan.items}
            courts={courts.flatMap((c) => {
              const p = plan.courts[c.id]
              return p
                ? [
                    {
                      key: c.id,
                      number: number(c.id),
                      caption: `${c.name} · ${c.active ? tr('clubMapEditor.libre') : tr('clubMapEditor.fermee')}`,
                      ...p,
                      tone: c.active ? ('free' as const) : ('closed' as const),
                    },
                  ]
                : []
            })}
          />
          {pieces.length ? null : (
            <Text style={styles.meta}>{tr('clubMapEditor.aucunePieceSurPlan')}</Text>
          )}
          <Text style={styles.note}>{tr('clubMapEditor.surTvClubChaque')}</Text>
        </View>
      </Dialog>
    </View>
  )
}

const sizeOf = (p: Pick<Piece, 'vertical' | 'kind'>, cell: number) => {
  const { w, h } = footprint(p)
  return { width: w * cell, height: h * cell }
}

/**
 * Zone qu'on touche ou fait glisser : le glisser démarre après quelques pixels, sinon c'est un
 * simple appui. Un seul répondeur gère les deux (un Pressable dedans capterait le geste).
 */
function Draggable({
  children,
  style,
  disabled,
  onPress,
  onStart,
  onMove,
  onEnd,
  onCancel,
}: {
  children: ReactNode
  style?: ViewStyle | (ViewStyle | false | undefined)[]
  disabled?: boolean
  onPress: () => void
  onStart: (px: number, py: number) => void
  onMove: (px: number, py: number) => void
  onEnd: () => void
  onCancel: () => void
}) {
  const cb = useRef({ onPress, onStart, onMove, onEnd, onCancel, disabled })
  cb.current = { onPress, onStart, onMove, onEnd, onCancel, disabled }
  const gesture = useRef({ x: 0, y: 0, moving: false })
  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (e) => {
        gesture.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY, moving: false }
      },
      onPanResponderMove: (e, g) => {
        const s = gesture.current
        if (!s.moving && !cb.current.disabled && Math.abs(g.dx) + Math.abs(g.dy) > 4) {
          s.moving = true
          cb.current.onStart(s.x, s.y)
        }
        if (s.moving) cb.current.onMove(e.nativeEvent.pageX, e.nativeEvent.pageY)
      },
      onPanResponderRelease: () =>
        gesture.current.moving ? cb.current.onEnd() : cb.current.onPress(),
      onPanResponderTerminate: () => cb.current.onCancel(),
    }),
  ).current
  return (
    <View {...responder.panHandlers} style={[styles.draggable, style]}>
      {children}
    </View>
  )
}

function GridLines({ cell, size }: { cell: number; size: MapSize }) {
  return (
    <>
      {Array.from({ length: size.cols - 1 }, (_, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: lignes fixes de la grille
          key={`c${i}`}
          style={[styles.vline, { left: (i + 1) * cell }]}
        />
      ))}
      {Array.from({ length: size.rows - 1 }, (_, i) => (
        <View
          // biome-ignore lint/suspicious/noArrayIndexKey: lignes fixes de la grille
          key={`r${i}`}
          style={[styles.hline, { top: (i + 1) * cell }]}
        />
      ))}
    </>
  )
}

/** Poignées aux quatre coins de la pièce sélectionnée. */
function Handles() {
  return (
    <View pointerEvents="none" style={styles.handles}>
      {(['tl', 'tr', 'bl', 'br'] as const).map((k) => (
        <View
          key={k}
          style={[
            styles.knob,
            k[0] === 't' ? { top: -6 } : { bottom: -6 },
            k[1] === 'l' ? { left: -6 } : { right: -6 },
          ]}
        />
      ))}
    </View>
  )
}

function PanelButton({
  label,
  onPress,
  danger,
}: {
  label: string
  onPress: () => void
  danger?: boolean
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.panelBtn, danger ? styles.panelBtnDanger : styles.half]}
    >
      <Text style={[styles.panelBtnText, danger && styles.alert]}>{label}</Text>
    </Pressable>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryLabel}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  )
}

function CourtPanel({
  court,
  number,
  onMap,
  onPatch,
  onRotate,
  onDuplicate,
  onRemove,
  onPlace,
}: {
  court: Court
  number: number
  onMap: boolean
  onPatch: (body: Partial<Pick<Court, 'name' | 'indoor' | 'active'>>) => void
  onRotate: () => void
  onDuplicate: () => void
  onRemove: () => void
  onPlace: () => void
}) {
  const [name, setName] = useState(court.name)
  const saveName = () => {
    if (name.trim() && name.trim() !== court.name) onPatch({ name: name.trim() })
  }
  return (
    <View style={styles.panel}>
      <Text style={styles.band}>{tr('clubMapEditor.pisteSelectionnee')}</Text>
      <View style={styles.panelHead}>
        <Text style={styles.panelNumber}>P{number}</Text>
        <Text style={styles.panelTitle} numberOfLines={1}>
          {court.name}
        </Text>
      </View>
      <Field
        label={tr('player.lastName')}
        value={name}
        onChangeText={setName}
        onBlur={saveName}
        onSubmitEditing={saveName}
      />
      <Choices
        fill
        options={[
          { value: 'in', label: tr('clubMapEditor.interieur') },
          { value: 'out', label: tr('ja.exterieur') },
        ]}
        value={court.indoor ? 'in' : 'out'}
        onChange={(v) => onPatch({ indoor: v === 'in' })}
      />
      <Switch
        label={tr('ja.disponible')}
        value={court.active}
        onChange={(active) => onPatch({ active })}
      />
      {onMap ? (
        <>
          <View style={styles.row}>
            <PanelButton label={tr('clubMapEditor.pivoterR')} onPress={onRotate} />
            <PanelButton label={tr('clubMapEditor.dupliquer')} onPress={onDuplicate} />
          </View>
          <PanelButton label={tr('clubMapEditor.retirerPlanSuppr')} danger onPress={onRemove} />
          <Text style={styles.note}>{tr('clubMapEditor.retirerPlanNeSupprime')}</Text>
        </>
      ) : (
        <Button label={tr('clubMapEditor.placerSurPlan')} onPress={onPlace} />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.papier },
  grow: { flexGrow: 1, flexShrink: 1, minWidth: 0 },
  gap: { width: 14 },
  row: { flexDirection: 'row', gap: 8 },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    flexWrap: 'wrap',
  },
  meta: { fontFamily: fonts.monoMedium, fontSize: 13, color: colors.grisTexte },
  status: { fontFamily: fonts.monoBold, fontSize: 13 },
  blue: { color: colors.piste },
  alert: { color: colors.alerte },
  grey: { color: colors.grisTexte },
  tvBtn: { backgroundColor: colors.encre, paddingHorizontal: 14, paddingVertical: 9 },
  tvBtnText: { fontFamily: fonts.display, fontSize: 17, color: colors.blanc },
  errorRow: { paddingHorizontal: 24, paddingTop: 8 },
  columns: { flex: 1, flexDirection: 'row', minHeight: 0 },
  leftScroll: { width: 296, flexGrow: 0, borderRightWidth: 1, borderColor: colors.encre },
  rightScroll: { width: 340, flexGrow: 0, borderLeftWidth: 1, borderColor: colors.encre },
  side: { padding: 18, gap: 10 },
  sideLeft: {},
  sideRight: { flexGrow: 1 },
  band: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.grisTexte, letterSpacing: 0.5 },
  bandGap: { marginTop: 18 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 2,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 58,
  },
  cardDone: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.grisTexte,
    backgroundColor: 'transparent',
  },
  cardSelected: { borderColor: colors.piste, borderStyle: 'solid', borderWidth: 2 },
  cardMoving: { borderStyle: 'dashed', borderColor: colors.piste, backgroundColor: 'transparent' },
  movingText: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.piste, paddingLeft: 20 },
  handle: { fontSize: 14, color: colors.grisTexte },
  cardNumber: { fontFamily: fonts.display, fontSize: 24, color: colors.piste },
  cardName: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  cardMeta: { fontFamily: fonts.monoMedium, fontSize: 12, color: colors.grisTexte },
  check: { fontFamily: fonts.monoBold, color: colors.piste },
  link: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.encre,
    textDecorationLine: 'underline',
    marginTop: 4,
  },
  items: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  itemCell: { width: '48%' },
  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1.5,
    borderColor: colors.encre,
    backgroundColor: colors.blanc,
    padding: 8,
  },
  itemIcon: {
    width: 26,
    height: 26,
    backgroundColor: colors.encre,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemIconOff: { backgroundColor: colors.grisTexte },
  itemIconText: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.blanc },
  itemName: { fontFamily: fonts.monoBold, fontSize: 12, color: colors.encre, flexShrink: 1 },
  hint: {
    fontFamily: fonts.monoMedium,
    fontSize: 12,
    lineHeight: 20,
    color: colors.grisTexte,
    marginTop: 24,
  },
  center: { flex: 1, minWidth: 0, backgroundColor: '#e8e5de' },
  boardWrap: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 12 },
  grid: { borderWidth: 2, borderColor: colors.encre, backgroundColor: colors.blanc },
  vline: { position: 'absolute', top: 0, bottom: 0, width: 1, backgroundColor: '#dcd9d2' },
  hline: { position: 'absolute', left: 0, right: 0, height: 1, backgroundColor: '#dcd9d2' },
  piece: { position: 'absolute' },
  draggable: { cursor: 'grab', userSelect: 'none' } as ViewStyle,
  hidden: { opacity: 0.25 },
  hiddenText: { display: 'none' },
  drop: {
    position: 'absolute',
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: colors.piste,
    backgroundColor: '#0068ad22',
  },
  dropBad: { borderColor: colors.alerte, backgroundColor: '#ae320022' },
  dropLabel: {
    position: 'absolute',
    zIndex: 2,
    backgroundColor: colors.piste,
    color: colors.blanc,
    fontFamily: fonts.monoBold,
    fontSize: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  dropLabelBad: { backgroundColor: colors.alerte },
  handles: {
    ...StyleSheet.absoluteFill,
    borderWidth: 2,
    borderColor: colors.piste,
    margin: -4,
  },
  knob: {
    position: 'absolute',
    width: 10,
    height: 10,
    borderWidth: 1.5,
    borderColor: colors.piste,
    backgroundColor: colors.blanc,
  },
  empty: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 20,
  },
  emptyTitle: { fontFamily: fonts.display, fontSize: 32, color: colors.encre },
  emptyText: {
    fontFamily: fonts.monoMedium,
    fontSize: 14,
    color: colors.encre,
    textAlign: 'center',
  },
  autoBtn: { backgroundColor: colors.encre, paddingHorizontal: 16, paddingVertical: 10 },
  autoText: { fontFamily: fonts.display, fontSize: 18, color: colors.blanc },
  toast: {
    position: 'absolute',
    bottom: 20,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    backgroundColor: colors.encre,
    paddingHorizontal: 16,
    paddingVertical: 12,
    maxWidth: 360,
  },
  toastText: { flexShrink: 1, fontFamily: fonts.monoBold, fontSize: 13, color: colors.blanc },
  toastUndo: {
    fontFamily: fonts.monoBold,
    fontSize: 13,
    color: colors.blanc,
    textDecorationLine: 'underline',
  },
  panel: { gap: 14, flexGrow: 1 },
  panelHead: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  panelNumber: { fontFamily: fonts.display, fontSize: 48, color: colors.piste },
  panelTitle: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.encre,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  panelBtn: {
    borderWidth: 1.5,
    borderColor: colors.encre,
    paddingVertical: 11,
    alignItems: 'center',
    backgroundColor: colors.blanc,
  },
  panelBtnDanger: { borderColor: colors.alerte },
  half: { flexGrow: 1, flexBasis: 0 },
  panelBtnText: { fontFamily: fonts.monoBold, fontSize: 13, color: colors.encre },
  note: { fontFamily: fonts.monoMedium, fontSize: 12, lineHeight: 18, color: colors.grisTexte },
  nothing: {
    flexGrow: 1,
    minHeight: 220,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.grisTexte,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    gap: 8,
  },
  nothingTitle: { fontFamily: fonts.display, fontSize: 22, color: colors.encre },
  nothingText: {
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    lineHeight: 20,
    color: colors.grisTexte,
    textAlign: 'center',
  },
  tvNote: { backgroundColor: colors.encre, padding: 14, gap: 8 },
  tvNoteKicker: { fontFamily: fonts.monoBold, fontSize: 11, color: colors.grisClair },
  tvNoteText: { fontFamily: fonts.monoBold, fontSize: 13, lineHeight: 19, color: colors.blanc },
  summary: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderColor: colors.encre,
    paddingVertical: 12,
  },
  summaryLabel: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  summaryValue: { fontFamily: fonts.monoBold, fontSize: 14, color: colors.encre },
  ghost: { position: 'absolute', opacity: 0.9, transform: [{ rotate: '-2deg' }] },
  preview: { gap: 16, alignItems: 'flex-start', padding: 4 },
})
