import { TENUP_FAILURE_THRESHOLD, TENUP_MIN_SAMPLE } from '@padelja/shared'

/** Fiches gardées en échantillon pour l'alerte et le back-office (adresse et raison, sans contenu). */
export const FAILURE_SAMPLE = 10

/**
 * Bilan d'un passage du connecteur (PJA-86) : fiches lues et en échec. Au-delà de 20 % d'échecs
 * (dès 5 fiches lues), le passage s'arrête et le connecteur se coupe : Ten'Up a sans doute changé
 * la structure de ses pages, mieux vaut ne rien écrire que d'écrire faux.
 */
export class RunHealth {
  checked = 0
  failed = 0
  readonly failures: { url: string; reason: string }[] = []
  /** Raison d'une coupure qui ne dépend pas du taux (sitemap vide…). */
  broken: string | null = null

  ok() {
    this.checked++
  }

  fail(url: string, reason: string) {
    this.checked++
    this.failed++
    if (this.failures.length < FAILURE_SAMPLE) this.failures.push({ url, reason })
  }

  /** Structure manifestement cassée : coupure quel que soit le nombre de fiches lues. */
  break(url: string, reason: string) {
    this.broken = reason
    if (this.failures.length < FAILURE_SAMPLE) this.failures.push({ url, reason })
  }

  get rate() {
    return this.checked ? this.failed / this.checked : 0
  }

  get tripped() {
    return (
      this.broken !== null ||
      (this.checked >= TENUP_MIN_SAMPLE && this.rate > TENUP_FAILURE_THRESHOLD)
    )
  }
}
