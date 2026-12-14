'use strict';
const prefix='aster-training-pwa-',version='5.0.0',cacheName=prefix+'v'+version;
const path=s=>new URL(s,self.registration.scope).href;
const files=['index.html','manifest.webmanifest','icon-180.png','icon-192.png','icon-512.png',
  ...['style.css','plan.js','guides.js','model.js','ui.js','training.js','stats.js','pages.js','app.js'].map(x=>x+'?v='+version)].map(path);
// A complete release is installed before this worker can serve it. Existing windows keep their worker.
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName);
  await cache.addAll(files.map(url=>new Request(url,{cache:'reload'})));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(k=>k.startsWith(prefix)&&k!==cacheName).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const req=event.request,url=new URL(req.url);
  if(req.method!=='GET'||url.origin!==self.location.origin)return;
  const nav=req.mode==='navigate'&&[path('./'),path('index.html')].includes(url.origin+url.pathname);
  if(!nav&&!files.includes(url.href))return;
  event.respondWith((async()=>{
    const cache=await caches.open(cacheName),key=nav?files[0]:url.href;
    const hit=await cache.match(key);
    if(hit)return hit;
    try{
      const res=await fetch(key,{cache:'reload'});
      if(res.ok){await cache.put(key,res.clone()).catch(()=>{});return res}
      if(!nav)return res;
    }catch{}
    return new Response('请联网重新打开 Aster Training。',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}});
  })());
});
