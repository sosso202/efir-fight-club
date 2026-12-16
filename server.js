const express=require('express'),{WebSocketServer}=require('ws')
const app=express()
const ownership=require('./club')(app)
app.get('/efir-server.js',(req,res)=>res.type('js').send('window.efirRelay=location.origin.replace(/^http/,"ws")+"/duel"'))
app.use(express.static(__dirname+'/public'))
const server=app.listen(process.env.PORT||8771)
const ws=new WebSocketServer({server,path:'/duel',maxPayload:32768})
const users=new Map()
ws.on('connection',async(s,req)=>{
 if(!req.headers.origin||!(req.headers.origin===process.env.GAME_ORIGIN||req.headers.origin==='https://efirfightclub.netlify.app'||['https://','http://'].some(p=>req.headers.origin===p+req.headers.host)))return s.close()
 s.on('error',()=>s.terminate())
 s.pause()
 s.live=true
 try{s.owned=await ownership(req)}catch{return s.terminate()}
 if(s.readyState!==1||!s.owned.length)return s.close()
 s.username=req.playerName
 s.resume()
 s.links=new Map()
 s.push=(...args)=>{if(s.readyState===1){if(s.bufferedAmount>1048576)return s.terminate();s.send(JSON.stringify(args))}}
 s.live=true;s.on('pong',()=>s.live=true)
 function drop(k){
  const other=s.links.get(k)
  if(other){s.links.delete(k);other.links.delete(k);other.push('end',k)}
 }
 s.on('close',()=>{
  if(users.get(s.id)===s)users.delete(s.id)
  for(const k of s.links.keys())drop(k)
 })
 let budget=400,stamp=Date.now()
 s.on('message',raw=>{
  if(Date.now()-stamp>1000){budget=400;stamp=Date.now()}
  if(--budget<0)return s.terminate()
  let a;try{a=JSON.parse(raw)}catch{return s.close()}
  if(!Array.isArray(a))return s.close()
  const [cmd,k,v]=a
  if(!s.id){
   if(cmd!=='hello'||typeof k!=='string'||!/^efir-(fight-club-v9-[A-Z2-9]{8}|glass-queue-[a-z0-9-]{1,180})$|^(pf-guest|seek)-[0-9-]{1,40}$/.test(k))return s.close()
   if(users.has(k)){s.push('error','unavailable-id');return s.close()}
   users.set(k,s);s.id=k;return s.push('open')
  }
  if(cmd==='result'){
   const game=k===s.game?.epoch?s.game:s.previousGame
   if(!game||game.closed||k!==game.epoch||(v!==0&&v!==1)||game.votes.has(s))return
   game.votes.set(s,v)
   if(game.votes.size===2){
    game.closed=true
    if(game.players[0]!==game.players[1]&&[...game.votes.values()].every(i=>i===v)){
     ownership.record(game.players[v],game.players[1-v]).then(()=>{
      for(const client of game.votes.keys())client.push('ranked')
     }).catch(e=>console.error('Result save failed',e.code))
    }
   }
   return
  }
  if(typeof k!=='string'||k.length>64)return s.close()
  if(cmd==='dial'){
   const t=users.get(v)
   if(!t||t===s||a[3]||s.links.size||t.links.size||
    !(s.id.startsWith('seek-')&&v.startsWith('efir-glass-')||s.id.startsWith('pf-guest-')&&v.startsWith('efir-fight-')))return s.push('error','peer-unavailable')
   t.player=k;t.links.set(k,s);s.links.set(k,t);t.push('incoming',k,s.id);s.push('connected',k)
  }else if(cmd==='send'&&Array.isArray(v)){
   const t=s.links.get(k)
   if(!t)return
   const host=s.id.startsWith('efir-fight-')
   if(['ready','pick'].includes(v[0])&&(host||!s.owned.includes(v[1])))return s.close()
   if(['draft','start'].includes(v[0])&&(!host||!s.owned.includes(v[1])||!t.owned.includes(v[2])))return s.close()
   if(v[0]==='start'||v[0]==='restart'){
    if(!host||v[0]==='restart'&&!s.game)return s.close()
    // The slower peer can finish reporting just after a rematch starts.
    s.previousGame=t.previousGame=s.game
    s.game=t.game={epoch:(s.game?.epoch||0)+1,players:[s.username,t.username],votes:new Map()}
   }
   t.push('data',k,v)
  }
  else if(cmd==='end')drop(k)
 })
})
setInterval(()=>{for(const s of ws.clients){if(!s.live)s.terminate();else{s.live=false;s.ping()}}},20000)
