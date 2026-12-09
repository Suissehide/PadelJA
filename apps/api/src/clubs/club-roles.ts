import type { ClubRole } from '../generated/prisma/client'
import type { PrismaService } from '../prisma/prisma.service'

/**
 * Rôles d'un utilisateur dans un club : les siens dans ce club, plus ceux qu'il a dans le club principal
 * de l'organisation du club (PJA-77 : admins d'organisation et JAP partagés valent sur tous les sites).
 * Un admin de site n'a de rôle que sur son site.
 */
export async function clubRolesOf(
  prisma: PrismaService,
  userId: string,
  clubId: string,
): Promise<ClubRole[]> {
  const rows = await prisma.membership.findMany({
    where: { userId, OR: [{ clubId }, { club: { mainOf: { sites: { some: { id: clubId } } } } }] },
    select: { role: true },
  })
  return [...new Set(rows.map((r) => r.role))]
}
