import type { Href } from 'expo-router'
import { useEffect, useState } from 'react'
import { api } from './api'
import { authClient } from './auth'
import { storage } from './storage'

/**
 * Espaces d'un compte (13/12/2026) : un seul compte par e-mail, joueur pour tout le monde, et
 * espace club pour qui a un rôle dans un club. La connexion ne demande pas lequel : on ouvre le
 * dernier utilisé, l'espace joueur pour qui n'a pas de club.
 */
export type Space = 'joueur' | 'club'

const LAST_SPACE = 'padelja_space'
/** Posé avant le lien magique ou Google / Apple : au retour sur l'accueil, on oriente vers l'espace. */
export const AFTER_LOGIN = 'padelja_after_login'

/** Écrans propres à l'espace joueur ; les écrans publics (tournoi, inscription) n'en changent pas. */
export const PLAYER_SPACE = new Set(['mes-tournois', 'profil-joueur', 'trouver'])

/** Dernier espace ouvert, pour y revenir à la prochaine connexion. */
export function rememberSpace(space: Space) {
  storage.set(LAST_SPACE, space)
}

/**
 * Page d'arrivée après la connexion. Avec un club : le dernier espace utilisé. Sans club : l'espace
 * choisi à la première connexion ; un compte neuf (ni choix, ni inscription) répond d'abord à
 * « Tu viens pour… » (/bienvenue).
 */
export async function spaceHome(): Promise<Href> {
  const { data } = await api.GET('/me').catch(() => ({ data: undefined }))
  if (!data) return '/'
  if (data.clubs > 0) return (await storage.get(LAST_SPACE)) === 'joueur' ? '/mes-tournois' : '/'
  if (data.chosenSpace === 'CLUB') return '/'
  if (data.chosenSpace === 'PLAYER') return '/mes-tournois'
  // Déjà inscrit à un tournoi (par un JA, ou par son partenaire) : c'est un joueur
  const mine = await api.GET('/me/tournaments').catch(() => ({ data: undefined }))
  const t = mine.data?.tournaments
  return Array.isArray(t) && t.length ? '/mes-tournois' : '/bienvenue'
}

/**
 * Compte connecté vu par l'API (session ou en-tête de dev, comme le menu du club) : e-mail et nombre
 * de clubs. null : pas connecté ou pas encore chargé.
 */
export function useAccount() {
  const { data: session } = authClient.useSession()
  const [account, setAccount] = useState<{ email: string; clubs: number } | null>(null)
  // biome-ignore lint/correctness/useExhaustiveDependencies: relu à chaque connexion ou déconnexion
  useEffect(() => {
    api
      .GET('/me')
      .then(({ data }) => setAccount(data ? { email: data.email, clubs: data.clubs } : null))
      .catch(() => setAccount(null))
  }, [session])
  return account
}

/** Nombre de clubs du compte connecté (null : pas connecté ou pas encore chargé). */
export const useClubCount = () => useAccount()?.clubs ?? null
