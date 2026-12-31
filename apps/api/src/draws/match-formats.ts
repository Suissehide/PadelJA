import {
  drawTemplate,
  type MatchFormatCode,
  meetsFormat,
  minFormat,
  raiseFormat,
} from '@padelja/fft-rules'
import type { Prisma } from '../generated/prisma/client'
import { type BracketLayout, templateKeys } from './brackets.service'

type EventRules = {
  category: string
  matchFormat: string
  tournament: { fftMinFormats: boolean; rulesVersion: string }
}

/** Format d'un match : le sien s'il a été relevé ou forcé, sinon celui de l'épreuve. */
export const formatOf = (m: { matchFormat: string | null }, event: { matchFormat: string }) =>
  (m.matchFormat ?? event.matchFormat) as MatchFormatCode

/** Format exigé pour un tour (`section` null : poules) ; null si la règle est coupée sur le tournoi. */
export const requiredFormat = (event: EventRules, section: string | null) =>
  event.tournament.fftMinFormats
    ? minFormat(event.category, section, event.tournament.rulesVersion)
    : null

/** Format à écrire sur un match (PJA-137) : relevé au minimum du tour, null s'il garde celui de l'épreuve. */
export function raisedFormat(event: EventRules, section: string | null): MatchFormatCode | null {
  if (!event.tournament.fftMinFormats) return null
  const own = event.matchFormat as MatchFormatCode
  const raised = raiseFormat(own, event.category, section, event.tournament.rulesVersion)
  return raised === own ? null : raised
}

/** Le format respecte-t-il le minimum du tour ? */
export const respectsMinimum = (event: EventRules, section: string | null, code: MatchFormatCode) =>
  meetsFormat(code, requiredFormat(event, section))

/** Statuts d'un match dont le format ne change plus. */
export const FORMAT_LOCKED = ['IN_PROGRESS', 'FINISHED', 'WALKOVER'] as const
export const isLocked = (status: string) => (FORMAT_LOCKED as readonly string[]).includes(status)

/** Catégorie ou format de l'épreuve modifiés : les matchs pas encore joués reprennent le format exigé. */
export async function syncFormats(tx: Prisma.TransactionClient, eventId: string) {
  const event = await tx.event.findUniqueOrThrow({
    where: { id: eventId },
    include: { tournament: true, stages: { include: { matches: true } } },
  })
  for (const stage of event.stages) {
    const layout = stage.layout as unknown as BracketLayout | null
    const sections = new Map(
      stage.type === 'BRACKET' && layout
        ? [...templateKeys(drawTemplate(layout.format, layout.size)).values()].map((k) => [
            `${k.round}:${k.order}`,
            k.match.section,
          ])
        : [],
    )
    const byFormat = new Map<MatchFormatCode | null, string[]>()
    for (const m of stage.matches) {
      const f = raisedFormat(event, sections.get(`${m.round}:${m.order}`) ?? null)
      byFormat.set(f, [...(byFormat.get(f) ?? []), m.id])
    }
    for (const [matchFormat, ids] of byFormat)
      await tx.match.updateMany({
        where: { id: { in: ids }, status: { notIn: [...FORMAT_LOCKED] } },
        data: { matchFormat },
      })
  }
}
