import { ConflictException } from '@nestjs/common'
import type { Prisma, PrismaClient } from '../generated/prisma/client'

type Db = Pick<PrismaClient, 'match'> | Prisma.TransactionClient

/**
 * Écrit un match seulement s'il est encore à la `version` lue par l'appelant, et l'incrémente.
 * Deux arbitres qui saisissent le même match : le second reçoit 409 avec la version actuelle.
 */
export async function updateMatchVersioned(
  db: Db,
  id: string,
  version: number,
  data: Omit<Prisma.MatchUncheckedUpdateManyInput, 'version' | 'id'>,
) {
  const { count } = await db.match.updateMany({
    where: { id, version },
    data: { ...data, version: { increment: 1 } },
  })
  if (count === 0) {
    const current = await db.match.findUnique({ where: { id }, select: { version: true } })
    throw new ConflictException({
      code: 'MATCH_VERSION_CONFLICT',
      message: current ? 'Le match a été modifié entre-temps' : 'Match introuvable',
      details: { currentVersion: current?.version ?? null },
    })
  }
  return db.match.findUniqueOrThrow({ where: { id } })
}
