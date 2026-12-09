import { Injectable, NotFoundException } from '@nestjs/common'
import type { Tournament as TournamentDto, UpdateTournamentInput } from '@padelja/shared'
import type { Tournament } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const isoDay = (d: Date) => d.toISOString().slice(0, 10)

export function toTournamentDto(t: Tournament): TournamentDto {
  return {
    id: t.id,
    code: t.code,
    clubId: t.clubId,
    name: t.name,
    homologationNumber: t.homologationNumber,
    startsOn: isoDay(t.startsOn),
    endsOn: isoDay(t.endsOn),
    status: t.status,
    source: t.source,
    rulesVersion: t.rulesVersion,
  }
}

@Injectable()
export class TournamentsService {
  constructor(private readonly prisma: PrismaService) {}

  async get(id: string) {
    const t = await this.prisma.tournament.findUnique({ where: { id } })
    if (!t) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Tournoi introuvable' })
    return toTournamentDto(t)
  }

  async update(id: string, input: UpdateTournamentInput) {
    return toTournamentDto(await this.prisma.tournament.update({ where: { id }, data: input }))
  }

  async getPublic(code: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { code },
      include: { club: { select: { name: true } } },
    })
    if (!t || t.status === 'DRAFT')
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun tournoi avec ce code' })
    return {
      code: t.code,
      name: t.name,
      startsOn: isoDay(t.startsOn),
      endsOn: isoDay(t.endsOn),
      status: t.status,
      clubName: t.club.name,
    }
  }
}
