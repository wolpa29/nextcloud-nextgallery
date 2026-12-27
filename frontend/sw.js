/* Offline is explicit: only the standalone /offline page and its static assets.
   Authenticated APIs, originals, navigation and previews are never cached here. */
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);if(event.request.method!=='GET'||url.origin!==self.location.origin)return;
 const offlinePath=new URL('./offline',self.location).pathname;
 const staticAsset=/\/(?:custom_)?apps\/nextgallery\/(?:js\/(?:main|map)\.js|css\/main\.css)$/.test(url.pathname);
 if(url.pathname!==offlinePath&&!staticAsset)return;
 event.respondWith((async()=>{
  try{return await fetch(event.request);}catch(error){
   let collection=url.searchParams.get('collection');
   // Older offline pages do not include the collection in stylesheet/script URLs.
   if(staticAsset&&!collection&&event.clientId){
    const client=await self.clients.get(event.clientId).catch(()=>null);
    if(client){
     const page=new URL(client.url);
     if(page.origin===url.origin&&page.pathname===offlinePath)collection=page.searchParams.get('collection');
    }
   }
   const names=(await caches.keys()).filter(k=>collection?k==='nextgallery-shell-'+collection:k.startsWith('nextgallery-shell-'));
   // An unqualified offline bookmark cannot choose between accounts or galleries.
   if(names.length>1)return new Response('Öffne den Offline-Link der gewünschten Galerie. / Open the offline link for your gallery.',{status:409,headers:{'Content-Type':'text/plain; charset=utf-8'}});
   for(const name of names){const response=await(await caches.open(name)).match(event.request,{ignoreSearch:true});if(response)return response;}
   return new Response('Keine Offline-Sammlung gespeichert.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  }
 })());
});
