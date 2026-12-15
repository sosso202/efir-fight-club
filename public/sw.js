const key='efir-club-6',home=new URL('./',self.location).href;
const scripts=['efir-server.js','preferences.js','duel.js','rollback.js'].map(name=>home+name);
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./',...scripts,'./peerjs.min.js','./manifest.webmanifest','./icon.png',...['bomb','smoke','swim','vomit','eggs','charm','balls','car','dumbbells','barrage','gravity','planes','dunk','storm','uranium','welcome','round1','round2','final','fight','ko','win','lose'].map(k=>'./voices/'+k+'.mp3')])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||!r.url.startsWith(home))return;
 if(scripts.includes(r.url))return e.respondWith(fetch(r,{cache:'no-store'}).catch(()=>caches.match(r)));
 if(r.mode==='navigate')e.respondWith(fetch(r).then(resp=>{
 if(resp.ok&&new URL(r.url).pathname===new URL(home).pathname){const copy=resp.clone();caches.open(key).then(c=>c.put(home,copy)).catch(()=>{})}
 return resp}).catch(()=>caches.match(home)));
 else if((['peerjs.min.js','icon.png','manifest.webmanifest'].includes(r.url.slice(home.length))||r.url.slice(home.length).startsWith('voices/')))e.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
});
