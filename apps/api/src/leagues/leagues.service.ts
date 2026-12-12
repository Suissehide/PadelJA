import { createHmac, timingSafeEqual } from 'node:crypto'
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common'
import {
  applyWithdrawals,
  type LeagueMatch,
  type LeagueScoring,
  leagueDates,
  leagueSchedule,
  leagueStandings,
  leagueWeeks,
} from '@padelja/scheduler'
import {
  generateTournamentCode,
  type League,
  type LeagueInput,
  type leagueMatchUpdateSchema,
  mailKit,
  type PublicLeague,
} from '@padelja/shared'
import type { z } from 'zod'
import { loadEnv } from '../config/env'
import type { Prisma } from '../generated/prisma/client'
import { JobsService } from '../jobs/jobs.service'
import { MailService } from '../mail/mail.service'
import { PrismaService } from '../prisma/prisma.service'

type Team = { id: string; name: string; email: string | null; withdrawn?: boolean }
type EndRule = { kind: 'MANUAL' | 'POINTS' | 'MATCHES'; value?: number }
type Sets = { a: number; b: number }[]
type Match = Omit<LeagueMatch, 'forfeit'> & {
  forfeit: string | null
  proposal: { sets: Sets; by: string } | null
  postponedTo?: string | null
}
type Row = Prisma.LeagueGetPayload<{ include: { club: true } }>

const DAY = 86_400_000
const ymd = (d: Date) => d.toISOString().slice(0, 10)
const sameSets = (x: Sets, y: Sets) => JSON.stringify(x) === JSON.stringify(y)
const notFound = () => new NotFoundException({ code: 'NOT_FOUND', message: 'Ligue introuvable' })
const json = (v: unknown) => v as Prisma.InputJsonValue

/** Ligues du club (PJA-75) : calendrier hebdomadaire, résultats par les joueurs avec confirmation, classement. */
@Injectable()
export class LeaguesService implements OnModuleInit {
  private readonly secret = loadEnv().BETTER_AUTH_SECRET ?? 'padelja-dev-league'
  private readonly appUrl = loadEnv().APP_URL

  constructor(
    private readonly prisma: PrismaService,
    private readonly jobs: JobsService,
    private readonly mail: MailService,
  ) {}

  async onModuleInit() {
    // Rappel la veille de chaque journée, à 18 h
    await this.jobs.handle('league.reminder', async () => void (await this.remindTomorrow()), {
      cron: '0 18 * * *',
    })
  }

  /** Jeton du lien personnel d'une équipe : `équipe.signature`, sans échéance (le temps de la ligue). */
  private token(leagueId: string, teamId: string) {
    const sig = createHmac('sha256', this.secret)
      .update(`league.${leagueId}.${teamId}`)
      .digest('base64url')
      .slice(0, 22)
    return `${teamId}.${sig}`
  }

  private teamOf(leagueId: string, token: string | undefined) {
    const teamId = token?.split('.')[0]
    if (!token || !teamId) return null
    const expected = Buffer.from(this.token(leagueId, teamId))
    const given = Buffer.from(token)
    return expected.length === given.length && timingSafeEqual(expected, given) ? teamId : null
  }

  /** Matchs comptés au classement (retraits appliqués) et classement selon le barème de la ligue. */
  private standings(l: Pick<Row, 'teams' | 'matches' | 'scoring'>) {
    const teams = l.teams as unknown as Team[]
    const counted = applyWithdrawals(
      l.matches as unknown as Match[],
      teams.filter((t) => t.withdrawn).map((t) => t.id),
    )
    return leagueStandings(
      teams.map((t) => t.id),
      counted,
      l.scoring as LeagueScoring,
    )
  }

  private publicView(l: Row, me: string | null): PublicLeague {
    const teams = l.teams as unknown as Team[]
    const matches = l.matches as unknown as Match[]
    const names = new Map(teams.map((t) => [t.id, t.name]))
    const breaks = l.breaks as string[]
    const dates = leagueDates(ymd(l.startsOn), l.weeks, breaks)
    return {
      code: l.code,
      name: l.name,
      level: l.level,
      club: l.club.name,
      startsOn: ymd(l.startsOn),
      weeks: l.weeks,
      breaks,
      scoring: l.scoring as LeagueScoring,
      endRule: l.endRule as EndRule,
      closed: !!l.closedAt,
      teams: teams.map((t) => ({ id: t.id, name: t.name, withdrawn: !!t.withdrawn })),
      matches: matches.map((m) => ({
        ...m,
        date: m.postponedTo ?? dates[m.week - 1] ?? ymd(l.startsOn),
      })),
      standings: this.standings(l).map((s) => ({ ...s, name: names.get(s.id) ?? '' })),
      me,
    }
  }

  /** Fin de saison automatique (PJA-115) : premier à N points, ou chaque équipe en lice à N matchs joués. */
  private reachedEnd(l: Pick<Row, 'teams' | 'matches' | 'scoring' | 'endRule'>) {
    const rule = l.endRule as EndRule
    if (rule.kind === 'MANUAL' || !rule.value) return false
    const value = rule.value
    const active = new Set(
      (l.teams as unknown as Team[]).filter((t) => !t.withdrawn).map((t) => t.id),
    )
    const rows = this.standings(l).filter((s) => active.has(s.id))
    return rule.kind === 'POINTS'
      ? rows.some((s) => s.points >= value)
      : rows.length > 0 && rows.every((s) => s.played >= value)
  }

  private open(l: { closedAt: Date | null }) {
    if (l.closedAt)
      throw new ConflictException({
        code: 'LEAGUE_CLOSED',
        message: 'Saison terminée : plus de saisie',
      })
  }

  /** Enregistre les matchs, et clôt la saison si la règle de fin est atteinte. */
  private save(l: Row, matches: Match[], extra: Prisma.LeagueUpdateInput = {}) {
    const next = { ...l, matches: json(matches), ...extra } as Row
    return this.prisma.league.update({
      where: { id: l.id },
      data: {
        matches: json(matches),
        ...extra,
        ...(this.reachedEnd(next) && { closedAt: new Date() }),
      },
      include: { club: true },
    })
  }

  async setDate(clubId: string, id: string, matchId: string, date: string | null) {
    const l = await this.get(clubId, id)
    const matches = l.matches as unknown as Match[]
    const m = matches.find((x) => x.id === matchId)
    if (!m) throw notFound()
    m.postponedTo = date
    return this.view(await this.save(l, matches))
  }

  async setClosed(clubId: string, id: string, closed: boolean) {
    await this.get(clubId, id)
    const l = await this.prisma.league.update({
      where: { id },
      data: { closedAt: closed ? new Date() : null },
      include: { club: true },
    })
    return this.view(l)
  }

  /** Retrait d'une équipe : résultats annulés avant la mi-parcours, matchs restants perdus ensuite. */
  async withdraw(clubId: string, id: string, teamId: string) {
    const l = await this.get(clubId, id)
    const teams = l.teams as unknown as Team[]
    const t = teams.find((x) => x.id === teamId)
    if (!t) throw notFound()
    t.withdrawn = true
    return this.view(await this.save(l, l.matches as unknown as Match[], { teams: json(teams) }))
  }

  private view(l: Row): League {
    const teams = l.teams as unknown as Team[]
    return {
      ...this.publicView(l, null),
      id: l.id,
      links: teams.map((t) => ({
        id: t.id,
        email: t.email,
        url: `${this.appUrl}/ligue/${l.code}?equipe=${this.token(l.id, t.id)}`,
      })),
    }
  }

  private async get(clubId: string, id: string) {
    const l = await this.prisma.league.findFirst({ where: { id, clubId }, include: { club: true } })
    if (!l) throw notFound()
    return l
  }

  /** Ligues du club, avec de quoi dire où chacune en est (journée, prochain match, tête du classement). */
  async list(clubId: string) {
    const rows = await this.prisma.league.findMany({
      where: { clubId },
      include: { club: true },
      orderBy: { startsOn: 'desc' },
    })
    const today = ymd(new Date())
    return rows.map((l) => {
      const v = this.publicView(l, null)
      const open = v.matches.filter((m) => !m.sets && !m.forfeit)
      return {
        id: l.id,
        code: l.code,
        name: l.name,
        level: l.level,
        startsOn: v.startsOn,
        weeks: l.weeks,
        currentWeek: Math.max(0, ...v.matches.filter((m) => m.date <= today).map((m) => m.week)),
        teams: v.teams.filter((t) => !t.withdrawn).length,
        nextDate:
          open
            .map((m) => m.date)
            .filter((d) => d >= today)
            .sort()[0] ?? null,
        closed: v.closed,
        leader: v.standings[0]?.played ? (v.standings[0]?.name ?? null) : null,
      }
    })
  }

  async create(clubId: string, input: LeagueInput) {
    const teams: Team[] = input.teams.map((t, i) => ({
      id: `t${i + 1}`,
      name: t.name,
      email: t.email,
    }))
    const weeks = input.rounds ? leagueWeeks(teams.length, input.rounds) : input.weeks
    const matches: Match[] = leagueSchedule(
      teams.map((t) => t.id),
      weeks,
    ).map((m) => ({ ...m, sets: null, forfeit: null, proposal: null }))
    for (let attempt = 0; ; attempt++) {
      try {
        const l = await this.prisma.league.create({
          data: {
            clubId,
            code: generateTournamentCode(),
            name: input.name,
            level: input.level,
            startsOn: new Date(input.startsOn),
            weeks,
            teams: json(teams),
            matches: json(matches),
            breaks: input.breaks,
            scoring: input.scoring,
            endRule: input.endRule,
          },
          include: { club: true },
        })
        return this.view(l)
      } catch (e) {
        if (attempt > 3 || (e as { code?: string }).code !== 'P2002') throw e
      }
    }
  }

  read(clubId: string, id: string) {
    return this.get(clubId, id).then((l) => this.view(l))
  }

  /** Correction par le club : résultat imposé ou forfait. */
  async setMatch(
    clubId: string,
    id: string,
    matchId: string,
    body: z.infer<typeof leagueMatchUpdateSchema>,
  ) {
    const l = await this.get(clubId, id)
    this.open(l)
    const matches = l.matches as unknown as Match[]
    const m = matches.find((x) => x.id === matchId)
    if (!m) throw notFound()
    if (body.forfeit && body.forfeit !== m.a && body.forfeit !== m.b)
      throw new ConflictException({
        code: 'NOT_IN_MATCH',
        message: 'Cette équipe ne joue pas ce match',
      })
    Object.assign(m, {
      sets: body.forfeit ? null : body.sets,
      forfeit: body.forfeit,
      proposal: null,
    })
    return this.view(await this.save(l, matches))
  }

  async publicRead(code: string, token?: string) {
    const l = await this.prisma.league.findUnique({
      where: { code: code.toUpperCase() },
      include: { club: true },
    })
    if (!l) throw notFound()
    return this.publicView(l, this.teamOf(l.id, token))
  }

  /** Résultat saisi par une équipe : proposé, puis confirmé quand l'adversaire saisit le même. */
  async submit(code: string, token: string, matchId: string, sets: Sets) {
    const l = await this.prisma.league.findUnique({
      where: { code: code.toUpperCase() },
      include: { club: true },
    })
    if (!l) throw notFound()
    this.open(l)
    const team = this.teamOf(l.id, token)
    const matches = l.matches as unknown as Match[]
    const m = matches.find((x) => x.id === matchId)
    if (!m) throw notFound()
    if (!team || (team !== m.a && team !== m.b))
      throw new ForbiddenException({
        code: 'NOT_YOUR_MATCH',
        message: 'Ce lien ne correspond pas à ce match',
      })
    if (m.sets || m.forfeit)
      throw new ConflictException({ code: 'ALREADY_CONFIRMED', message: 'Résultat déjà validé' })
    let status: 'PROPOSED' | 'CONFIRMED' = 'PROPOSED'
    if (m.proposal && m.proposal.by !== team && sameSets(m.proposal.sets, sets)) {
      m.sets = sets
      m.proposal = null
      status = 'CONFIRMED'
    } else m.proposal = { sets, by: team }
    await this.save(l, matches)
    return { status }
  }

  /** Rappel e-mail aux équipes qui jouent demain (lien personnel de saisie inclus). */
  async remindTomorrow(now = new Date()) {
    const tomorrow = ymd(new Date(now.getTime() + DAY))
    const leagues = await this.prisma.league.findMany({
      where: { startsOn: { lte: new Date(tomorrow) }, closedAt: null },
      include: { club: true },
    })
    let sent = 0
    for (const l of leagues) {
      const v = this.view(l)
      const teams = l.teams as unknown as Team[]
      for (const m of v.matches.filter((x) => x.date === tomorrow && !x.sets && !x.forfeit))
        for (const [own, other] of [
          [m.a, m.b],
          [m.b, m.a],
        ]) {
          const t = teams.find((x) => x.id === own)
          const link = v.links.find((x) => x.id === own)?.url
          if (!t?.email || !link) continue
          const vs = teams.find((x) => x.id === other)?.name ?? ''
          await this.mail.send({
            to: t.email,
            subject: `${l.name} : journée ${m.week} demain`,
            text: `Demain, journée ${m.week} de ${l.name} (${l.club.name}) contre ${vs}. Saisis le résultat ici : ${link}`,
            html: mailKit.mailPage({
              title: 'Match demain',
              context: l.club.name,
              preheader: `Journée ${m.week} de ${l.name} contre ${vs}.`,
              body: `${mailKit.p(`${mailKit.b(l.name)} : ton équipe joue demain.`)}
${mailKit.board(`Journée ${m.week}`, `Contre ${vs}`)}
${mailKit.p('Après le match, une des deux équipes saisit le score depuis ce lien.')}
${mailKit.button(link, 'Saisir le résultat')}`,
              footer: `Tu reçois ce rappel parce que ton équipe joue la ligue ${mailKit.esc(l.name)} de ${mailKit.esc(l.club.name)}.`,
            }),
          })
          sent++
        }
    }
    return sent
  }
}
