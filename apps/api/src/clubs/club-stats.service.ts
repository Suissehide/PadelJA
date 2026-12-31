import { createHash, randomBytes } from 'node:crypto'
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common'
import type { ClubStats, PublicClub } from '@padelja/shared'
import { creditedCents } from '../payments/payable'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'

const IN = ['CONFIRMED', 'WILDCARD', 'QUALIFYING']
const DAY = 86_400_000
const hashKey = (key: string) => createHash('sha256').update(key).digest('hex')
const ymd = (d: Date) => d.toISOString().slice(0, 10)

/** Espace club (PJA-72) : chiffres du directeur de club, calculés à la demande sur les tournois du club. */
@Injectable()
export class ClubStatsService {
  constructor(private readonly prisma: PrismaService) {}

  async stats(clubId: string): Promise<ClubStats> {
    const tournaments = await this.prisma.tournament.findMany({
      where: { clubId, status: { notIn: ['DRAFT', 'CANCELLED'] }, deletedAt: null },
      orderBy: { startsOn: 'desc' },
      include: {
        events: {
          include: {
            registrations: {
              include: {
                payments: true,
                team: { include: { members: { include: { player: true } } } },
              },
            },
          },
        },
      },
    })
    const today = new Date(new Date().toDateString())
    const categories = new Map<
      string,
      { label: string; teams: number; capacity: number; tournaments: number }
    >()
    const players = new Map<
      string,
      { name: string; licence: string; tournaments: Set<string>; categories: Set<string> }
    >()
    const rows = tournaments.map((t) => {
      let online = 0
      let onSite = 0
      const active: Date[] = []
      const events = t.events.map((e) => {
        const label = eventLabel(e)
        const regs = e.registrations.filter((r) => IN.includes(r.status))
        for (const r of e.registrations)
          for (const p of r.payments) {
            const cents = creditedCents(p, e.priceCents * 2)
            if (p.method === 'ONLINE') online += cents
            else if (p.method !== 'WAIVED') onSite += cents
          }
        for (const r of regs) {
          active.push(r.createdAt)
          for (const m of r.team.members) {
            const key = m.player.licence
            const pl = players.get(key) ?? {
              name: `${m.player.firstName} ${m.player.lastName}`,
              licence: key,
              tournaments: new Set(),
              categories: new Set(),
            }
            pl.tournaments.add(t.id)
            pl.categories.add(label)
            players.set(key, pl)
          }
        }
        const c = categories.get(label) ?? { label, teams: 0, capacity: 0, tournaments: 0 }
        c.teams += regs.length
        c.capacity += e.maxTeams
        c.tournaments++
        categories.set(label, c)
        return { label, teams: regs.length, capacity: e.maxTeams }
      })
      const teams = events.reduce((s, e) => s + e.teams, 0)
      const capacity = events.reduce((s, e) => s + e.capacity, 0)
      active.sort((a, b) => a.getTime() - b.getTime())
      const filling = capacity > 0 && active.length >= capacity ? active[capacity - 1] : undefined
      return {
        id: t.id,
        code: t.code,
        name: t.name,
        startsOn: ymd(t.startsOn),
        status: t.status,
        upcoming: t.endsOn >= today,
        teams,
        capacity,
        daysToFill:
          filling && active[0]
            ? Math.round(((filling.getTime() - active[0].getTime()) / DAY) * 10) / 10
            : null,
        onlineCents: online,
        onSiteCents: onSite,
        events,
      }
    })
    const started = rows.filter((r) => r.capacity > 0 && r.startsOn <= ymd(new Date()))
    return {
      totals: {
        tournaments: rows.length,
        teams: rows.reduce((s, r) => s + r.teams, 0),
        fill: started.length
          ? Math.round(
              (started.reduce((s, r) => s + Math.min(1, r.teams / r.capacity), 0) /
                started.length) *
                100,
            ) / 100
          : 0,
        onlineCents: rows.reduce((s, r) => s + r.onlineCents, 0),
        onSiteCents: rows.reduce((s, r) => s + r.onSiteCents, 0),
      },
      tournaments: rows,
      categories: [...categories.values()].sort((a, b) => b.teams - a.teams),
      players: [...players.values()]
        .filter((p) => p.tournaments.size >= 2)
        .sort((a, b) => b.tournaments.size - a.tournaments.size || a.name.localeCompare(b.name))
        .slice(0, 50)
        .map((p) => ({
          name: p.name,
          licence: p.licence,
          tournaments: p.tournaments.size,
          categories: [...p.categories],
        })),
    }
  }

  /** Page publique du club : tournois publiés à venir (inscriptions ouvertes en tête) et passés. */
  async publicPage(clubId: string): Promise<PublicClub> {
    const club = await this.prisma.club.findUnique({
      where: { id: clubId },
      include: {
        tournaments: {
          // Sans les tournois mis à la corbeille
          where: { status: { notIn: ['DRAFT', 'ARCHIVED'] }, deletedAt: null },
          orderBy: { startsOn: 'asc' },
          include: { events: { orderBy: { createdAt: 'asc' } } },
        },
      },
    })
    // Club provisoire (PJA-134) : pas de page au nom d'un club qui n'a rien demandé
    if (!club || club.provisional)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Club introuvable' })
    const today = new Date(new Date().toDateString())
    return {
      name: club.name,
      pro: club.pro,
      city: club.city,
      address: club.address,
      logoUrl: club.logoUrl,
      color: club.color,
      // Annulé : affiché comme tel jusqu'à sa date, puis retiré
      tournaments: club.tournaments
        .filter((t) => t.status !== 'CANCELLED' || t.endsOn >= today)
        .map((t) => ({
          code: t.code,
          name: t.name,
          startsOn: ymd(t.startsOn),
          endsOn: ymd(t.endsOn),
          status: t.status,
          upcoming: t.endsOn >= today,
          registrationOpen: t.status === 'REGISTRATION_OPEN',
          postponedFrom: t.postponedFrom ? ymd(t.postponedFrom) : null,
          events: t.events.map(eventLabel),
        })),
    }
  }

  /** Nouvelle clé d'API (Club Pro) : l'ancienne cesse de fonctionner. */
  async newApiKey(clubId: string) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    if (!club.pro)
      throw new ForbiddenException({
        code: 'PRO_REQUIRED',
        message: 'Réservé à l’abonnement Club Pro',
      })
    const key = `pja_${randomBytes(24).toString('base64url')}`
    await this.prisma.club.update({ where: { id: clubId }, data: { apiKeyHash: hashKey(key) } })
    return { key }
  }

  /** Club d'une clé d'API, ou refus. */
  async clubOfKey(key: string | undefined) {
    const club = key
      ? await this.prisma.club.findUnique({
          where: { apiKeyHash: hashKey(key) },
          select: { id: true, pro: true },
        })
      : null
    if (!club?.pro)
      throw new UnauthorizedException({ code: 'BAD_API_KEY', message: 'Clé d’API invalide' })
    return club.id
  }
}
