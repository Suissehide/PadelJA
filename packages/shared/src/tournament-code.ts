import { z } from 'zod'

/** Alphabet du code tournoi : sans 0/O, 1/I/L, pour se dicter et se taper sans erreur. */
export const TOURNAMENT_CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const TOURNAMENT_CODE_LENGTH = 6

/** Code court qui retrouve un tournoi (QR, champ « code du tournoi »). Saisie tolérante : minuscules et espaces acceptés. */
export const tournamentCodeSchema = z
  .string()
  .transform((s) => s.replace(/\s+/g, '').toUpperCase())
  .pipe(
    z
      .string()
      .length(TOURNAMENT_CODE_LENGTH)
      .regex(new RegExp(`^[${TOURNAMENT_CODE_ALPHABET}]+$`), 'Code tournoi invalide'),
  )

/** Tire un code au hasard ; `random` injectable pour les tests. L'unicité est vérifiée par la base. */
export function generateTournamentCode(random: () => number = Math.random): string {
  let code = ''
  for (let i = 0; i < TOURNAMENT_CODE_LENGTH; i++) {
    code += TOURNAMENT_CODE_ALPHABET[Math.floor(random() * TOURNAMENT_CODE_ALPHABET.length)]
  }
  return code
}
