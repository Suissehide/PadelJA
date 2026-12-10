import { createApiClient } from '@padelja/api-client'
import { API_URL } from './auth'

/** Client de l'API pour les routes publiques (aucune session sur le site). */
export const api = createApiClient(API_URL)

export function errorMessage(error: unknown): string {
  if (error && typeof error === 'object' && 'message' in error) return String(error.message)
  return 'Serveur injoignable'
}
