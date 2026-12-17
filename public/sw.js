const key='efir-club-7',home=new URL('./',self.location).href;
const assets=[
  "assets/d0fa07ff63dd60cb.woff2",
  "assets/3787a5a419171630.woff2",
  "assets/e65e3e1cd5f3c4c6.png",
  "assets/2de4593bee496925.png",
  "assets/a68af4a9f89db025.png",
  "assets/367af0fb466be652.png",
  "assets/aa31eb68c54c36b8.png",
  "assets/d87fb89a2b61858b.png",
  "assets/e5c11fc289f17571.png",
  "assets/fb06869714a11211.png",
  "assets/40eca0d8d6183ddb.png",
  "assets/dacac3d8af730eda.png",
  "assets/d40ee8700b2c45c5.png",
  "assets/e5d16b27883d8aab.png",
  "assets/04b209d697222dc0.png",
  "assets/704c38e7bc3166a1.png",
  "assets/360a2ea3a670a1a2.png",
  "assets/b316c938f502ce4e.png",
  "assets/e3d598129bbe6151.png",
  "assets/ceec8e5570b0fbe1.jpeg",
  "assets/09960e225cc120c3.jpeg",
  "assets/35f02c639e62cfa0.png",
  "assets/10cbd8ce5924d940.png"
];
const scripts=['efir-server.js','preferences.js','duel.js','rollback.js'].map(name=>home+name);
self.addEventListener('install',e=>e.waitUntil(caches.open(key).then(c=>c.addAll(['./',...assets,...scripts,'./peerjs.min.js','./manifest.webmanifest','./icon.png',...['bomb','smoke','swim','vomit','eggs','charm','balls','car','dumbbells','barrage','gravity','planes','dunk','storm','uranium','welcome','round1','round2','final','fight','ko','win','lose'].map(k=>'./voices/'+k+'.mp3')])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.delete('efir-club-6').then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method!=='GET'||!r.url.startsWith(home))return;
 if(r.url.startsWith(home+'assets/'))return e.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
 if(scripts.includes(r.url))return e.respondWith(fetch(r,{cache:'no-store'}).catch(()=>caches.match(r)));
 if(r.mode==='navigate')e.respondWith(fetch(r).then(resp=>{
 if(resp.ok&&new URL(r.url).pathname===new URL(home).pathname){const copy=resp.clone();caches.open(key).then(c=>c.put(home,copy)).catch(()=>{})}
 return resp}).catch(()=>caches.match(home)));
 else if((['peerjs.min.js','icon.png','manifest.webmanifest'].includes(r.url.slice(home.length))||r.url.slice(home.length).startsWith('voices/')))e.respondWith(caches.match(r).then(hit=>hit||fetch(r)));
});
