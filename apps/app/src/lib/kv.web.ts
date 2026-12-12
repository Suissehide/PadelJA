/** Stockage durable sur le web : localStorage. */
export const kv = {
  get: (k: string) => Promise.resolve(localStorage.getItem(k)),
  set: (k: string, v: string) => Promise.resolve(localStorage.setItem(k, v)),
}
