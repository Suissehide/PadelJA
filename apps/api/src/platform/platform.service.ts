import { Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common'
import { type FftRules, registerRules } from '@padelja/fft-rules'
import type { MojaTemplateInput, PlatformClub } from '@padelja/shared'
import type { Prisma } from '../generated/prisma/client'
import { PrismaService } from '../prisma/prisma.service'

const json = (v: unknown) =>
  v === null || v === undefined ? undefined : (v as Prisma.InputJsonValue)

/** Back-office plateforme (PJA-78) : clubs, comptes, abonnements, support, gabarits MOJA, référentiel FFT. */
@Injectable()
export class PlatformService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  /** Les saisons saisies au back-office sont chargées dans fft-rules dès le démarrage. */
  async onModuleInit() {
    for (const r of await this.prisma.rulesVersion.findMany())
      registerRules(r.version, r.rules as unknown as FftRules)
  }

  private audit(
    actorId: string,
    action: string,
    target: string,
    before?: unknown,
    after?: unknown,
  ) {
    return this.prisma.auditLog.create({
      data: { actorId, action, target, before: json(before), after: json(after) },
    })
  }

  async search(q: string) {
    const term = q.trim()
    if (term.length < 2) return { clubs: [], users: [] }
    const like = { contains: term, mode: 'insensitive' as const }
    const [clubs, users] = await Promise.all([
      this.prisma.club.findMany({
        where: { OR: [{ name: like }, { city: like }, { id: term }, { fftNumber: term }] },
        select: { id: true, name: true, city: true, pro: true },
        take: 20,
        orderBy: { name: 'asc' },
      }),
      this.prisma.user.findMany({
        where: { OR: [{ email: like }, { name: like }, { licence: term }] },
        select: { id: true, email: true, name: true },
        take: 20,
        orderBy: { email: 'asc' },
      }),
    ])
    return { clubs, users }
  }

  async club(id: string): Promise<PlatformClub> {
    const c = await this.prisma.club.findUnique({
      where: { id },
      include: {
        organization: true,
        memberships: { include: { user: { select: { email: true, name: true } } } },
        _count: { select: { tournaments: true } },
      },
    })
    if (!c) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Club introuvable' })
    const online = await this.prisma.payment.aggregate({
      where: {
        method: 'ONLINE',
        status: { in: ['SUCCEEDED', 'PARTIALLY_REFUNDED', 'DISPUTED'] },
        registration: { event: { tournament: { clubId: id } } },
      },
      _sum: { amountCents: true, refundedCents: true, feeCents: true },
    })
    return {
      id: c.id,
      name: c.name,
      city: c.city,
      pro: c.pro,
      organization: c.organization?.name ?? null,
      createdAt: c.createdAt.toISOString(),
      tournaments: c._count.tournaments,
      members: c.memberships.map((m) => ({
        userId: m.userId,
        email: m.user.email,
        name: m.user.name,
        role: m.role,
      })),
      onlineCents: (online._sum.amountCents ?? 0) - (online._sum.refundedCents ?? 0),
      commissionCents: online._sum.feeCents ?? 0,
    }
  }

  /** Abonnement Club Pro posé à la main en attendant la facturation (PJA-70). */
  async setPro(actorId: string, id: string, pro: boolean) {
    const before = await this.club(id)
    await this.prisma.club.update({ where: { id }, data: { pro } })
    await this.audit(actorId, 'club.pro', id, { pro: before.pro }, { pro })
    return this.club(id)
  }

  /** Ouverture d'une session « en tant que » : journalisée, valable 8 h (voir AuthService). */
  async impersonate(actorId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true },
    })
    if (!user) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Compte introuvable' })
    await this.audit(actorId, 'impersonate.start', userId, null, { email: user.email })
    return { userId: user.id, email: user.email }
  }

  templates(activeOnly = false) {
    return this.prisma.mojaTemplate
      .findMany({ where: activeOnly ? { active: true } : {}, orderBy: { id: 'asc' } })
      .then((rows) =>
        rows.map((t) => ({
          id: t.id,
          layout: t.layout as MojaTemplateInput['layout'],
          columns: t.columns as Record<string, string[]>,
          active: t.active,
        })),
      )
  }

  async saveTemplate(actorId: string, t: MojaTemplateInput) {
    const before = await this.prisma.mojaTemplate.findUnique({ where: { id: t.id } })
    const data = { layout: t.layout, columns: t.columns, active: t.active }
    await this.prisma.mojaTemplate.upsert({
      where: { id: t.id },
      create: { id: t.id, ...data },
      update: data,
    })
    await this.audit(
      actorId,
      'moja.template',
      t.id,
      before && { layout: before.layout, columns: before.columns, active: before.active },
      data,
    )
    return this.templates()
  }

  rules() {
    return this.prisma.rulesVersion.findMany({ orderBy: { version: 'asc' } }).then((rows) =>
      rows.map((r) => ({
        version: r.version,
        rules: r.rules as Record<string, unknown> & FftRulesKeys,
      })),
    )
  }

  async saveRules(actorId: string, version: string, rules: Record<string, unknown>) {
    const before = await this.prisma.rulesVersion.findUnique({ where: { version } })
    const value = { ...rules, version }
    await this.prisma.rulesVersion.upsert({
      where: { version },
      create: { version, rules: value as Prisma.InputJsonValue },
      update: { rules: value as Prisma.InputJsonValue },
    })
    registerRules(version, value as unknown as FftRules)
    await this.audit(actorId, 'fft.rules', version, before?.rules ?? null, value)
    return this.rules()
  }

  auditLog(limit = 100) {
    return this.prisma.auditLog
      .findMany({ orderBy: { createdAt: 'desc' }, take: Math.min(limit, 500) })
      .then((rows) => rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })))
  }
}

type FftRulesKeys = {
  sportingYear: number
  categories: string[]
  formats: Record<string, unknown>
  points: Record<string, unknown>
}
