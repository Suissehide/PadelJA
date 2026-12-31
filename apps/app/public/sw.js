/*
 * Service worker de l'app web : notifications seulement (PJA-141). Aucun cache et aucun écouteur `fetch` :
 * l'app se charge toujours depuis le serveur, une nouvelle version n'attend jamais.
 * Contenu d'une notification : `PushNote` (apps/api/src/push/push.service.ts).
 */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

const show = (note) =>
  self.registration.showNotification(note.title, {
    body: note.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: note.tag,
    renotify: Boolean(note.tag),
    data: { url: note.url, respond: note.respond, title: note.title, tag: note.tag },
    actions: note.respond
      ? [
          { action: 'CONFIRMED', title: note.respond.confirm },
          { action: 'DECLINED', title: note.respond.decline },
        ]
      : [],
  })

self.addEventListener('push', (event) => {
  if (event.data) event.waitUntil(show(event.data.json()))
})

/** Ramène l'onglet ou l'app déjà ouverte sur la bonne page, sinon en ouvre une. */
async function open(url) {
  const target = new URL(url || '/', self.location.origin).href
  const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
  const page = windows.find((w) => w.url === target) ?? windows[0]
  if (!page || !target.startsWith(self.location.origin)) return self.clients.openWindow(target)
  await page.focus()
  if (page.url !== target) await page.navigate(target).catch(() => self.clients.openWindow(target))
}

/** « Je confirme » / « Je ne peux pas » sans ouvrir l'app ; le résultat remplace la notification. */
async function answer({ respond, title, tag, url }, response) {
  const res = await fetch(respond.url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ response, at: respond.at }),
  }).catch(() => null)
  // Hors ligne ou erreur : la page « ma paire » prend le relais
  if (!res || (!res.ok && res.status !== 409)) return open(url)
  await show({
    title,
    tag,
    url,
    body: !res.ok
      ? respond.failed
      : response === 'CONFIRMED'
        ? respond.confirmed
        : respond.declined,
  })
}

self.addEventListener('notificationclick', (event) => {
  const { data } = event.notification
  event.notification.close()
  event.waitUntil(event.action ? answer(data, event.action) : open(data.url))
})
