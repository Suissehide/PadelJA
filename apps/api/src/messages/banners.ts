import type { PublicMessage } from '@padelja/shared'
import type { TournamentMessage } from '../generated/prisma/client'
import type { PrismaService } from '../prisma/prisma.service'

export const publicMessage = (m: TournamentMessage): PublicMessage => ({
  id: m.id,
  kind: m.kind as PublicMessage['kind'],
  minutes: m.minutes,
  place: m.place,
  text: m.text,
  audience: m.audience as PublicMessage['audience'],
  eventLabel: m.eventLabel,
  slotAt: m.slotAt?.toISOString() ?? null,
  createdAt: m.createdAt.toISOString(),
})

/** Bandeaux à l'écran sur la page publique et la TV : les 3 derniers encore valables. */
export async function activeBanners(prisma: PrismaService, tournamentId: string) {
  const messages = await prisma.tournamentMessage.findMany({
    where: { tournamentId, bannerUntil: { gt: new Date() } },
    orderBy: { createdAt: 'desc' },
    take: 3,
  })
  return messages.map(publicMessage)
}
