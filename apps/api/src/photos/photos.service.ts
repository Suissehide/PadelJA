import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import type { photoInputSchema } from '@padelja/shared'
import type { z } from 'zod'
import { isOnline } from '../common/online'
import type { Photo } from '../generated/prisma/client'
import { LiveGateway } from '../live/live.gateway'
import { PrismaService } from '../prisma/prisma.service'

const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Photo introuvable' })
const view = (p: Omit<Photo, 'data'>) => ({
  id: p.id,
  caption: p.caption,
  matchId: p.matchId,
  width: p.width,
  height: p.height,
  path: `/public/photos/${p.id}.jpg`,
  hidden: !!p.hiddenAt,
  createdAt: p.createdAt.toISOString(),
})
const META = {
  id: true,
  tournamentId: true,
  matchId: true,
  caption: true,
  width: true,
  height: true,
  hiddenAt: true,
  createdById: true,
  createdAt: true,
} as const

/** Photos de matchs et du tournoi (PJA-100) : ajout par l'équipe, galerie publique, retrait à la demande. */
@Injectable()
export class PhotosService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly live: LiveGateway,
  ) {}

  async add(tournamentId: string, userId: string, input: z.infer<typeof photoInputSchema>) {
    const data = Buffer.from(input.data, 'base64')
    // JPEG : commence par FF D8 FF
    if (data.length < 3 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff)
      throw new BadRequestException({ code: 'NOT_JPEG', message: 'Image JPEG attendue' })
    if (input.matchId) {
      const m = await this.prisma.match.findFirst({
        where: { id: input.matchId, stage: { event: { tournamentId } } },
      })
      if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Match introuvable' })
    }
    const p = await this.prisma.photo.create({
      data: {
        tournamentId,
        matchId: input.matchId ?? null,
        caption: input.caption,
        width: input.width,
        height: input.height,
        data,
        createdById: userId,
      },
      select: META,
    })
    this.live.publish(tournamentId, 'photos.changed')
    return view(p)
  }

  async list(tournamentId: string) {
    const list = await this.prisma.photo.findMany({
      where: { tournamentId },
      select: META,
      orderBy: { createdAt: 'desc' },
    })
    return list.map(view)
  }

  async remove(tournamentId: string, id: string) {
    const { count } = await this.prisma.photo.deleteMany({ where: { id, tournamentId } })
    if (!count) throw notFound()
    this.live.publish(tournamentId, 'photos.changed')
  }

  /** Le JA remet en ligne une photo dont le retrait a été demandé à tort. */
  async restore(tournamentId: string, id: string) {
    const { count } = await this.prisma.photo.updateMany({
      where: { id, tournamentId },
      data: { hiddenAt: null },
    })
    if (!count) throw notFound()
    this.live.publish(tournamentId, 'photos.changed')
    return this.list(tournamentId)
  }

  async publicList(code: string) {
    const t = await this.prisma.tournament.findUnique({
      where: { code },
      select: { id: true, status: true, deletedAt: true },
    })
    if (!isOnline(t))
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun tournoi avec ce code' })
    const list = await this.prisma.photo.findMany({
      where: { tournamentId: t.id, hiddenAt: null },
      select: META,
      orderBy: { createdAt: 'desc' },
    })
    return list.map(view)
  }

  async image(id: string) {
    const p = await this.prisma.photo.findUnique({
      where: { id },
      select: { data: true, hiddenAt: true },
    })
    if (!p || p.hiddenAt) throw notFound()
    return Buffer.from(p.data)
  }

  /** Retrait demandé depuis la page publique : la photo disparaît partout tout de suite. */
  async requestRemoval(id: string) {
    const p = await this.prisma.photo.findUnique({ where: { id }, select: { tournamentId: true } })
    if (!p) throw notFound()
    await this.prisma.photo.update({ where: { id }, data: { hiddenAt: new Date() } })
    this.live.publish(p.tournamentId, 'photos.changed')
  }
}
