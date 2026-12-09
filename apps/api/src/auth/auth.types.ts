import type { Request } from 'express'

export type AuthUser = {
  id: string
  email: string
  name: string | null
  platformAdmin?: boolean
  /** Support (PJA-78) : admin plateforme connecté « en tant que » cet utilisateur. */
  impersonatedBy?: string
}
export type AuthRequest = Request & { user?: AuthUser }
