import { createApiClient } from '@padelja/api-client'

const baseUrl = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000'
/** Dev : compte du seed utilisé comme connexion tant que l'authentification (PJA-13) n'existe pas. */
const devUserId = process.env.EXPO_PUBLIC_DEV_USER_ID

export const api = createApiClient(baseUrl, devUserId ? { 'x-dev-user-id': devUserId } : undefined)

/** Message d'erreur de l'API (`{ code, message }`) ou repli lisible. */
export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return 'Serveur injoignable'
}
