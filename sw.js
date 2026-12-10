/* Service worker: guarda o app para abrir sem internet e recebe as notificações. */
const VERSAO = 'ssma-v2';
const ARQS = ['./', 'index.html', 'config.js', 'comum.js', 'app.js', 'manifest.json', 'manifest-admin.json', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQS)).then(() => self.skipWaiting())) });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO && k !== 'ssma-cred' && k !== 'ssma-fontes').map(k => caches.delete(k)))).then(() => self.clients.claim())) });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (u.origin === location.origin) {
    // rede primeiro (para pegar atualizações), com o que estiver guardado como reserva
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const cp = r.clone(); caches.open(VERSAO).then(c => c.put(e.request, cp)) } return r })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
  } else if (/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) {
    e.respondWith(caches.open('ssma-fontes').then(c => c.match(e.request).then(r => r || fetch(e.request).then(n => { c.put(e.request, n.clone()); return n }))));
  }
});
self.addEventListener('push', e => {
  e.waitUntil((async () => {
    let titulo = 'SSMA', texto = 'Você tem um novo aviso. Toque para abrir.';
    try {
      const c = await caches.open('ssma-cred'), r = await c.match('/cred');
      if (r) { const cr = await r.json(); const res = await fetch(cr.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ acao: 'ultimo_aviso', colab: cr.colab, token: cr.token, admin: cr.admin }) }); const j = await res.json(); if (j.ok && j.aviso) { titulo = j.aviso.titulo; texto = j.aviso.texto } }
    } catch (err) { }
    await self.registration.showNotification(titulo, { body: texto, icon: 'icone-192.png', badge: 'icone-192.png', tag: 'ssma', renotify: true });
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => { for (const c of cs) { if ('focus' in c) return c.focus() } return self.clients.openWindow('./') }));
});
