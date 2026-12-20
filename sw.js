/* HAKIM OPTICS ACADEMY — lightweight offline-first application shell */
const CACHE_NAME='alhakim-academy-v110-bilingual-narration-2026-12-20';
const MEDIA_CACHE='alhakim-academy-media-v1';
const COMPLETE_KEY='./__offline_install_complete__';
// These three files are the minimum needed to display and operate the portal offline.
const CORE_REQUIRED=[
 './index.html',
 './styles.css?v=academy-support-settings-20261217-01',
 './app.js?v=academy-support-settings-20261217-01',
 './ai-lecture-hall.css?v=ai-lecture-hall-bilingual-audio-02',
 './ai-lecture-hall.js?v=ai-lecture-hall-01'
];
// Optional assets must never prevent the application shell from being installed.
const CORE_OPTIONAL=[
 './','./styles.css','./app.js','./clinical-skills.js','./clinical-cases-runtime.js','./ai-lecture-hall.js','./ai-lecture-hall.css',
 './offline-assets.json','./manifest.webmanifest','./offline.html','./assets/academy-hero.svg',
 './icon-192.png','./icon-512.png','./alhakim-logo.png','./assets/founder-photo.jpg'
];
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function fetchAndCache(cache,path){
 const url=new URL(path,self.registration.scope).href;
 let lastError;
 for(let attempt=1;attempt<=3;attempt++){
  try{
   const response=await fetch(url,{cache:'reload'});
   if(!response.ok)throw new Error('HTTP '+response.status);
   await cache.put(url,response.clone());
   return true;
  }catch(error){lastError=error;if(attempt<3)await sleep(350*attempt)}
 }
 throw new Error('Offline asset unavailable: '+path+' ('+(lastError?.message||'download failed')+')');
}
self.addEventListener('install',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  // Install the portal shell first. An optional image, icon, or helper script
  // failing must not cancel offline access to the login portal.
  for(const path of CORE_REQUIRED)await fetchAndCache(cache,path);
  await Promise.allSettled(CORE_OPTIONAL.map(path=>fetchAndCache(cache,path)));
  // Keep the current application session stable. The new worker waits until
  // all tabs using the previous worker are closed, then activates naturally.
 })());
});
self.addEventListener('activate',event=>{
 event.waitUntil((async()=>{
  const cache=await caches.open(CACHE_NAME);
  const keys=await caches.keys();
  const PRESERVED_CACHES=new Set([CACHE_NAME,MEDIA_CACHE,'alhakim-academy-reference-text-v2']);
  await Promise.all(keys.filter(key=>key.startsWith('alhakim-academy-')&&!PRESERVED_CACHES.has(key)).map(key=>caches.delete(key)));
  // Do not take over already-open pages; apply this worker on the next launch.
 })());
});
async function networkFirst(request,cache){
 try{
  const response=await fetch(request,{cache:'no-store'});
  if(response&&response.ok)await cache.put(request,response.clone());
  return response;
 }catch(_){
  return await cache.match(request,{ignoreSearch:true})||await cache.match(new URL('./index.html',self.registration.scope).href)||
   new Response('Offline',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
 }
}
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET')return;
 const url=new URL(event.request.url);
 if(url.origin!==self.location.origin)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE_NAME);
  const mediaCache=await caches.open(MEDIA_CACHE);
  const offlineMedia=await mediaCache.match(event.request);
  if(offlineMedia)return offlineMedia;
  const navigation=event.request.mode==='navigate';
  const appShell=navigation||/\.(?:html?|js|css|json|webmanifest)$/i.test(url.pathname);
  if(appShell){
   // Prefer the current published HTML/JS/CSS on every online visit.
   // Fall back to the last verified cached copy only when the network is unavailable.
   try{
    const response=await fetch(event.request,{cache:'no-store'});
    if(response&&response.ok)await cache.put(event.request,response.clone());
    return response;
   }catch(_){
    const cached=await cache.match(event.request,{ignoreSearch:true});
    return cached||await cache.match(new URL('./index.html',self.registration.scope).href)||
     new Response('Offline',{status:503,headers:{'Content-Type':'text/plain;charset=utf-8'}});
   }
  }
  const cached=await cache.match(event.request,{ignoreSearch:true});
  if(cached)return cached;
  try{
   const response=await fetch(event.request);
   if(response.ok)await cache.put(event.request,response.clone());
   return response;
  }catch(_){
   return await cache.match(new URL('./offline.html',self.registration.scope).href)||new Response('Offline',{status:503});
  }
 })());
});
self.addEventListener('push',event=>{
 let payload={title:'أكاديمية الحكيم',body:'وصل استفسار جديد من أحد الطلاب.',url:'./'};
 try{if(event.data){const data=event.data.json();payload={...payload,...data}}}catch(_){if(event.data)payload.body=event.data.text()}
 event.waitUntil(self.registration.showNotification(payload.title||'أكاديمية الحكيم',{
  body:payload.body||'وصل استفسار جديد من أحد الطلاب.',
  icon:'./icon-192.png',badge:'./icon-192.png',tag:payload.tag||'academy-support-inquiry',
  renotify:true,data:{url:payload.url||'./'}
 }));
});
self.addEventListener('notificationclick',event=>{
 event.notification.close();
 event.waitUntil((async()=>{
  const target=new URL(event.notification.data?.url||'./',self.registration.scope).href;
  const clients=await self.clients.matchAll({type:'window',includeUncontrolled:true});
  for(const client of clients){if('focus'in client){await client.focus();client.navigate(target);return}}
  if(self.clients.openWindow)await self.clients.openWindow(target);
 })());
});
