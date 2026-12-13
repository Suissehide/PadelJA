import { Injectable, NotFoundException } from '@nestjs/common'
import {
  availabilitySlotsSchema,
  type FavoritePartner,
  favoritePartnerInputSchema,
  type MyPayments,
  type PlayerProfile,
  type UpdatePlayerProfileInput,
  updatePlayerProfileSchema,
} from '@padelja/shared'
import type { z } from 'zod'
import { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'
import { eventLabel } from '../public/registration.mails'

const PARTNER = {
  id: true,
  licence: true,
  firstName: true,
  lastName: true,
  sex: true,
  birthYear: true,
  ranking: true,
  email: true,
} as const

/**
 * Espace joueur (13/12/2026) : profil saisi une fois et repris à chaque inscription, partenaires
 * favoris, historique des paiements. Le compte reste celui de la connexion (un par e-mail) : un
 * JA peut aussi être joueur.
 */
@Injectable()
export class ProfileService {
  constructor(private readonly prisma: PrismaService) {}

  /** Profil joueur, ou null s'il n'est pas encore rempli. */
  async get(userId: string): Promise<PlayerProfile | null> {
    const p = await this.prisma.playerProfile.findUnique({ where: { userId } })
    return p
      ? { ...p, availabilitySlots: availabilitySlotsSchema.catch(null).parse(p.availabilitySlots) }
      : null
  }

  /**
   * Profil proposé à la première visite : la licence du profil JA et le nom du compte (Google,
   * Apple), sinon la dernière fiche joueur inscrite avec cet e-mail.
   */
  async suggestion(userId: string): Promise<PlayerProfile> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } })
    const player = await this.prisma.player.findFirst({
      where: { email: { equals: user.email, mode: 'insensitive' } },
      orderBy: { updatedAt: 'desc' },
    })
    const [first = '', ...rest] = user.name.trim().split(/\s+/)
    return {
      licence: player?.licence ?? user.licence,
      firstName: player?.firstName ?? first,
      lastName: player?.lastName ?? rest.join(' '),
      sex: player?.sex ?? null,
      birthYear: player?.birthYear ?? null,
      ranking: player?.ranking ?? null,
      clubName: player?.clubName ?? null,
      phone: player?.phone ?? null,
      availabilitySlots: null,
      shareWithClubs: true,
    }
  }

  async save(userId: string, input: UpdatePlayerProfileInput) {
    const data = updatePlayerProfileSchema.parse(input)
    const fields = { ...data, availabilitySlots: data.availabilitySlots ?? Prisma.DbNull }
    await this.prisma.playerProfile.upsert({
      where: { userId },
      create: { ...fields, userId },
      update: fields,
    })
    return (await this.get(userId)) as PlayerProfile
  }

  partners(userId: string): Promise<FavoritePartner[]> {
    return this.prisma.favoritePartner.findMany({
      where: { userId },
      select: PARTNER,
      orderBy: [{ updatedAt: 'desc' }],
    })
  }

  /** Ajoute (ou met à jour, même licence) un partenaire favori. */
  async addPartner(userId: string, input: z.input<typeof favoritePartnerInputSchema>) {
    const data = favoritePartnerInputSchema.parse(input)
    return this.prisma.favoritePartner.upsert({
      where: { userId_licence: { userId, licence: data.licence } },
      create: { ...data, userId },
      update: data,
      select: PARTNER,
    })
  }

  async removePartner(userId: string, id: string) {
    const { count } = await this.prisma.favoritePartner.deleteMany({ where: { id, userId } })
    if (!count)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Partenaire introuvable' })
  }

  /**
   * Profil d'un joueur retrouvé par sa licence, pour un JA qui remplit une inscription : seulement
   * si le joueur l'a permis. Recherche exacte, jamais de liste (pas d'annuaire).
   */
  async forClubs(licence: string) {
    const p = await this.prisma.playerProfile.findFirst({
      where: { licence, shareWithClubs: true, sex: { not: null } },
      include: { user: { select: { email: true } } },
      orderBy: { updatedAt: 'desc' },
    })
    if (!p?.licence || !p.sex)
      throw new NotFoundException({ code: 'NOT_FOUND', message: 'Aucun profil joueur partagé' })
    return {
      licence: p.licence,
      firstName: p.firstName,
      lastName: p.lastName,
      sex: p.sex,
      birthYear: p.birthYear,
      ranking: p.ranking,
      email: p.user.email,
      phone: p.phone,
    }
  }

  /**
   * Paiements des inscriptions du joueur (mêmes règles de rattachement que « Mes tournois » : e-mail
   * du joueur ou contact de l'inscription), les plus récents d'abord. Les essais en attente ou
   * échoués ne sont pas listés.
   */
  async payments(userId: string): Promise<MyPayments> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } })
    const email = { equals: user.email, mode: 'insensitive' as const }
    const rows = await this.prisma.payment.findMany({
      where: {
        status: { notIn: ['PENDING', 'FAILED'] },
        registration: {
          OR: [
            { contactEmail: email },
            { team: { members: { some: { player: { email } } } } },
            { shares: { some: { email } } },
          ],
        },
      },
      include: {
        share: { include: { player: true } },
        registration: { include: { event: { include: { tournament: true } } } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    })
    const mine = user.email.toLowerCase()
    return rows.map((p) => {
      const t = p.registration.event.tournament
      const s = p.share
      return {
        id: p.id,
        at: p.createdAt.toISOString(),
        tournament: t.name,
        code: t.code,
        event: eventLabel(p.registration.event),
        for: !s
          ? 'La paire'
          : s.player.email?.toLowerCase() === mine || s.email?.toLowerCase() === mine
            ? 'Ma part'
            : `Part de ${s.player.firstName} ${s.player.lastName}`,
        amountCents: p.amountCents,
        refundedCents: p.refundedCents,
        method: p.method,
        status: p.status,
      }
    })
  }
}
