/** Événements Umami (PJA-49), sans cookie. Le script Umami est chargé dans le layout. */
export function track(name: string) {
  ;(window as { umami?: { track: (n: string) => void } }).umami?.track(name)
}
