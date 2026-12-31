import { createHash } from 'node:crypto'
import type { Club, Invitation } from '../generated/prisma/client'

export const INVITATION_TTL_MS = 7 * 24 * 3600 * 1000

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

export const toClubDto = (c: Club) => ({
  id: c.id,
  name: c.name,
  address: c.address,
  city: c.city,
  logoUrl: c.logoUrl,
  color: c.color,
  openingHours: c.openingHours,
  subdomain: c.subdomain,
  customDomain: c.customDomain,
  hidePoweredBy: c.hidePoweredBy,
  monthlyReport: c.monthlyReport,
  provisional: c.provisional,
})

export const toInvitationDto = (i: Invitation) => ({
  id: i.id,
  email: i.email,
  role: i.role,
  expiresAt: i.expiresAt.toISOString(),
  acceptedAt: i.acceptedAt?.toISOString() ?? null,
  revokedAt: i.revokedAt?.toISOString() ?? null,
})
