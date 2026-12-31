// Старая копия сайта жила на устройстве. Этот файл её удаляет и открывает страницу переезда.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (/^(fish-|maia-)/.test(k)) await caches.delete(k); await self.clients.claim(); const l = await self.clients.matchAll({ type: 'window' }); await self.registration.unregister(); for (const c of l) c.navigate(c.url).catch(() => {}); })()));
