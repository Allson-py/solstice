/* Retire le mode hors ligne d'une ancienne version : sans cela, les navigateurs qui l'ont installé
   resteraient bloqués sur les anciens fichiers. À garder tant que des joueurs peuvent l'avoir. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('solstice-')).map((k) => caches.delete(k))))
      .then(() => self.registration.unregister())
  );
});
