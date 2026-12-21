import { config } from 'dotenv'

// Lit apps/api/.env s'il existe, sinon le .env à la racine du monorepo
config({ path: ['.env', '../../.env'], quiet: true })

import { CURRENT_RULES_VERSION } from '@padelja/fft-rules'
import { DPA_VERSION } from '@padelja/shared'
import { PrismaPg } from '@prisma/adapter-pg'
import { PrismaClient } from '../src/generated/prisma/client'

// Données de développement (fictives), rejouables : `pnpm db:seed` remet tout à l'identique.

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
})

const day = (offset: number) => {
  const d = new Date()
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() + offset)
  return d
}

async function main() {
  const club = await prisma.club.upsert({
    where: { id: 'club-demo' },
    update: {},
    create: {
      id: 'club-demo',
      name: 'Padel Club Bordeaux Lac',
      address: '12 avenue du Lac',
      city: 'Bordeaux',
      openingHours: 'Lun-Ven 9h-23h, Sam-Dim 8h-22h',
      dpaVersion: DPA_VERSION,
      dpaAcceptedAt: new Date(),
      dpaAcceptedById: 'admin-demo',
      // Crédits SMS de démonstration (PJA-60) ; en dev les SMS restent dans le journal de l'API
      smsCredits: 100,
    },
  })
  for (const [position, name] of ['P1', 'P2', 'P3', 'Central'].entries()) {
    await prisma.court.upsert({
      where: { clubId_name: { clubId: club.id, name } },
      update: { position },
      create: {
        clubId: club.id,
        name,
        position,
        isCentral: name === 'Central',
        indoor: position < 2,
        lighting: true,
      },
    })
  }

  const jap = await prisma.user.upsert({
    where: { email: 'jap@padelja.dev' },
    update: {},
    create: { id: 'jap-demo', email: 'jap@padelja.dev', name: 'Juge-arbitre démo' },
  })
  await prisma.membership.upsert({
    where: { userId_clubId_role: { userId: jap.id, clubId: club.id, role: 'JAP' } },
    update: {},
    create: { userId: jap.id, clubId: club.id, role: 'JAP' },
  })

  // Adjoint du tournoi, admin du club, et un JAP extérieur (pour tester les refus)
  for (const [id, email, name] of [
    ['adjoint-demo', 'adjoint@padelja.dev', 'Adjoint démo'],
    ['admin-demo', 'admin@padelja.dev', 'Admin du club'],
    ['autre-demo', 'autre@padelja.dev', 'JAP d’un autre club'],
    ['joueur-demo', 'joueur@padelja.dev', 'Lucas Martin'],
  ] as const) {
    await prisma.user.upsert({ where: { email }, update: {}, create: { id, email, name } })
  }
  // Équipe Padel JA (back-office /plateforme, PJA-78) : jamais en production, où ce droit se pose à la main
  if (process.env.NODE_ENV !== 'production')
    await prisma.user.upsert({
      where: { email: 'plateforme@padelja.dev' },
      update: { platformAdmin: true },
      create: {
        id: 'plateforme-demo',
        email: 'plateforme@padelja.dev',
        name: 'Équipe Padel JA',
        platformAdmin: true,
      },
    })
  await prisma.membership.upsert({
    where: { userId_clubId_role: { userId: 'admin-demo', clubId: club.id, role: 'ADMIN' } },
    update: {},
    create: { userId: 'admin-demo', clubId: club.id, role: 'ADMIN' },
  })
  await prisma.membership.upsert({
    where: {
      userId_clubId_role: { userId: 'adjoint-demo', clubId: club.id, role: 'ASSISTANT' },
    },
    update: {},
    create: { userId: 'adjoint-demo', clubId: club.id, role: 'ASSISTANT' },
  })

  const season = await prisma.season.upsert({
    where: { label: '2026-2027' },
    update: { rulesVersion: CURRENT_RULES_VERSION },
    create: {
      label: '2026-2027',
      rulesVersion: CURRENT_RULES_VERSION,
      startsOn: new Date('2026-09-01'),
      endsOn: new Date('2027-08-31'),
    },
  })

  const tournament = await prisma.tournament.upsert({
    where: { code: 'K7M2QP' },
    update: { startsOn: day(3), endsOn: day(4), name: 'Open du Lac' },
    create: {
      id: 'tournoi-demo',
      code: 'K7M2QP',
      clubId: club.id,
      name: 'Open du Lac',
      startsOn: day(3),
      endsOn: day(4),
      status: 'REGISTRATION_OPEN',
      rulesVersion: season.rulesVersion,
    },
  })
  await prisma.tournamentReferee.upsert({
    where: { tournamentId_userId: { tournamentId: tournament.id, userId: jap.id } },
    update: {},
    create: { tournamentId: tournament.id, userId: jap.id, role: 'JAP' },
  })
  await prisma.tournamentReferee.upsert({
    where: { tournamentId_userId: { tournamentId: tournament.id, userId: 'adjoint-demo' } },
    update: {},
    create: { tournamentId: tournament.id, userId: 'adjoint-demo', role: 'ASSISTANT' },
  })
  for (const [id, category, gender] of [
    ['event-p100-m', 'P100', 'MEN'],
    ['event-p25-d', 'P25', 'WOMEN'],
  ] as const) {
    await prisma.event.upsert({
      where: { id },
      update: { priceCents: 2000 },
      create: {
        id,
        tournamentId: tournament.id,
        seasonId: season.id,
        category,
        gender,
        matchFormat: 'A1',
        drawFormat: 'POULES',
        maxTeams: 16,
        priceCents: 2000,
      },
    })
  }
  console.log('Seed : club démo, 4 pistes, saison 2026-2027, tournoi K7M2QP')
}

main()
  .finally(() => prisma.$disconnect())
  .catch((error) => {
    console.error(error)
    process.exit(1)
  })
