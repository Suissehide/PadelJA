import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common'
import type { Organization } from '@padelja/shared'
import { PrismaService } from '../prisma/prisma.service'
import { clubRolesOf } from './club-roles'
import { ClubStatsService } from './club-stats.service'

/**
 * Réseau de clubs (PJA-77) : une organisation portée par le club principal, des sites rattachés.
 * Les admins et JAP du club principal agissent sur tous les sites ; un admin de site ne voit que son site.
 */
@Injectable()
export class OrganizationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly stats: ClubStatsService,
  ) {}

  /** Transforme un club en club principal : aucune donnée déplacée, le club devient le premier site. */
  async create(clubId: string, name: string) {
    const club = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
    if (club.organizationId)
      throw new ConflictException({
        code: 'ALREADY_IN_NETWORK',
        message: 'Ce club fait déjà partie d’un réseau',
      })
    const org = await this.prisma.organization.create({ data: { name, mainClubId: clubId } })
    await this.prisma.club.update({ where: { id: clubId }, data: { organizationId: org.id } })
    return this.view(clubId)
  }

  private async mainOrg(clubId: string) {
    const org = await this.prisma.organization.findUnique({ where: { mainClubId: clubId } })
    if (!org)
      throw new ForbiddenException({
        code: 'MAIN_ONLY',
        message: 'Réservé au club principal du réseau',
      })
    return org
  }

  async addSite(
    clubId: string,
    userId: string,
    input: { clubId: string } | { name: string; city: string | null },
  ) {
    const org = await this.mainOrg(clubId)
    if ('clubId' in input) {
      const site = await this.prisma.club.findUnique({ where: { id: input.clubId } })
      if (!site) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Club introuvable' })
      // Rattacher un club existant demande d'en être admin directement
      const own = await this.prisma.membership.findFirst({
        where: { userId, clubId: site.id, role: 'ADMIN' },
      })
      if (!own)
        throw new ForbiddenException({
          code: 'FORBIDDEN',
          message: 'Il faut être admin du club à rattacher',
        })
      if (site.organizationId)
        throw new ConflictException({
          code: 'ALREADY_IN_NETWORK',
          message: 'Ce club fait déjà partie d’un réseau',
        })
      await this.prisma.club.update({ where: { id: site.id }, data: { organizationId: org.id } })
    } else {
      const main = await this.prisma.club.findUniqueOrThrow({ where: { id: clubId } })
      await this.prisma.club.create({
        data: {
          name: input.name,
          city: input.city,
          organizationId: org.id,
          dpaVersion: main.dpaVersion,
          dpaAcceptedAt: new Date(),
        },
      })
    }
    return this.view(clubId)
  }

  async removeSite(clubId: string, siteId: string) {
    const org = await this.mainOrg(clubId)
    if (siteId === clubId)
      throw new ConflictException({
        code: 'MAIN_SITE',
        message: 'Le club principal ne se détache pas',
      })
    const { count } = await this.prisma.club.updateMany({
      where: { id: siteId, organizationId: org.id },
      data: { organizationId: null },
    })
    if (!count) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Site introuvable' })
    return this.view(clubId)
  }

  /** Réseau vu depuis le club principal, statistiques consolidées par site (admins du club principal). */
  async view(clubId: string): Promise<Organization> {
    const org = await this.prisma.organization.findUnique({
      where: { mainClubId: clubId },
      include: { sites: { orderBy: { name: 'asc' } } },
    })
    if (!org)
      throw new NotFoundException({
        code: 'NO_NETWORK',
        message: 'Ce club n’est pas un club principal',
      })
    const sites = await Promise.all(
      org.sites.map(async (s) => {
        const { totals } = await this.stats.stats(s.id)
        return {
          id: s.id,
          name: s.name,
          city: s.city,
          main: s.id === clubId,
          tournaments: totals.tournaments,
          teams: totals.teams,
          onlineCents: totals.onlineCents,
          onSiteCents: totals.onSiteCents,
        }
      }),
    )
    const sum = (k: 'tournaments' | 'teams' | 'onlineCents' | 'onSiteCents') =>
      sites.reduce((t, s) => t + s[k], 0)
    return {
      id: org.id,
      name: org.name,
      mainClubId: clubId,
      sites: sites.sort((a, b) => Number(b.main) - Number(a.main)),
      totals: {
        tournaments: sum('tournaments'),
        teams: sum('teams'),
        onlineCents: sum('onlineCents'),
        onSiteCents: sum('onSiteCents'),
      },
    }
  }

  /** Club principal du réseau d'un site, si l'utilisateur en est admin (pour l'écran du site). */
  async networkOf(clubId: string, userId: string) {
    const club = await this.prisma.club.findUnique({
      where: { id: clubId },
      include: { organization: true },
    })
    const mainId = club?.organization?.mainClubId
    if (!mainId) return null
    const roles = await clubRolesOf(this.prisma, userId, mainId)
    return {
      name: club.organization?.name ?? '',
      mainClubId: mainId,
      admin: roles.includes('ADMIN'),
    }
  }
}
