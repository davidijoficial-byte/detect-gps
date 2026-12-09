const CACHE='detect-gps-pwa-v25';
const OFFLINE_MAP_CACHE='detect-gps-offline-map-v2';
const APP_SHELL=['./','./index.html','./manifest.webmanifest','./src/maplibre-bridge.js','./src/offline-maps.js'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('detect-gps-') && key!==CACHE && key!==OFFLINE_MAP_CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  const url=new URL(request.url);
  if(request.method!=='GET')return;
  if(url.origin!==self.location.origin){
    event.respondWith((async()=>{
      const cache=await caches.open(OFFLINE_MAP_CACHE);
      const cached=await cache.match(request);
      if(cached)return cached;
      const response=await fetch(request);
      if(response.ok && (url.hostname==='basemaps.cartocdn.com' || url.hostname==='unpkg.com')) {
        await cache.put(request,response.clone());
      }
      return response;
    })());
    return;
  }
  if(request.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/')){
    event.respondWith(fetch(request).then(response=>{
      if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
      return response;
    }).catch(()=>caches.match(request).then(cached=>cached||caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached=>cached||fetch(request).then(response=>{
    if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(request,copy));}
    return response;
  })));
});
