import { ConflictException, Injectable, NotFoundException } from '@nestjs/common'
import { printName } from '@padelja/shared'
import { PrismaService } from '../prisma/prisma.service'
import { type PodiumFormat, podiumPng } from './podium'
import { RankingService } from './ranking.service'

/** Visuel podium d'une épreuve terminée (PJA-76), noms filtrés comme sur la page publique (PJA-52). */
@Injectable()
export class PodiumService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ranking: RankingService,
  ) {}

  async png(code: string, eventId: string | undefined, format: PodiumFormat) {
    const t = await this.prisma.tournament.findUnique({
      where: { code: code.toUpperCase() },
      include: { club: true },
    })
    if (!t || t.status === 'DRAFT')
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    const { events } = await this.ranking.ranking(t.id)
    const event = eventId ? events.find((e) => e.eventId === eventId) : events[0]
    if (!event) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Épreuve introuvable' })
    const rows = event.rows.filter((r) => r.from <= 3)
    if (!rows.some((r) => r.from === 1) || event.problems.some((p) => p.includes('non terminé')))
      throw new ConflictException({
        code: 'NOT_FINISHED',
        message: 'Le podium sera disponible à la fin de l’épreuve',
      })
    const year = t.startsOn.getFullYear()
    return podiumPng(
      {
        tournament: t.name,
        club: t.club.name,
        color: t.club.color,
        event: event.label,
        date: t.startsOn.toLocaleDateString('fr-FR', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        }),
        rows: rows.map((r) => ({
          place: r.from,
          names: r.players
            .map((p) =>
              printName({ ...p, ranking: null } as Parameters<typeof printName>[0], true, year),
            )
            .join(' / '),
        })),
      },
      format,
    )
  }
}
