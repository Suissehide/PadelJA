/** Nombre minimal de rotations pour jouer `matches` matchs sur `courts` pistes. Le moteur complet : PJA-33. */
export function minRotations(matches: number, courts: number): number {
  if (courts <= 0) throw new Error('Il faut au moins une piste')
  return Math.ceil(matches / courts)
}
