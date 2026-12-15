const crypto=require('node:crypto'),db=new(require('node:sqlite').DatabaseSync)(__dirname+'/club.sqlite')
db.exec('PRAGMA busy_timeout=5000;CREATE TABLE IF NOT EXISTS players(u TEXT PRIMARY KEY,p TEXT,data TEXT);CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,u TEXT,expires INTEGER);CREATE TABLE IF NOT EXISTS codes(id TEXT PRIMARY KEY,f INTEGER,used TEXT);CREATE TABLE IF NOT EXISTS rewards(id TEXT PRIMARY KEY,u TEXT,f INTEGER,expires INTEGER,event TEXT UNIQUE)')
const sql=s=>db.prepare(s),token=()=>crypto.randomBytes(16).toString('hex'),hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const names='Iyes Mohammed Ahmed Yacine Adam Michael Medjo Moayad Abdallah Rayen Amine Carlo RayenB Sems Hassan Lassaad Fahd'.split(' '),cost=[null,3,3,3,4,4,5,4,4,6,7,6,7,null,8,null,null]
if(require.main===module){
 const f=names.findIndex(n=>n.toLowerCase()===process.argv[2]?.toLowerCase())
 if(f<0)throw Error('Choose '+names.join(', '))
 const code=token().slice(0,20).toUpperCase()
 sql('INSERT INTO codes VALUES(?,?,NULL)').run(hash(code),f)
 console.log(names[f],code);process.exit()
}
const get=u=>JSON.parse(sql('SELECT data FROM players WHERE u=?').get(u)?.data||'null')
const save=(u,d)=>sql('UPDATE players SET data=? WHERE u=?').run(JSON.stringify(d),u)
const sid=r=>hash(r.headers.cookie?.match(/(?:^|; *)efir=([a-f0-9]{32})(?:;|$)/)?.[1]||'')
const user=r=>sql('SELECT u FROM sessions WHERE id=? AND expires>?').get(sid(r),Date.now())?.u
const secret=process.env.REWARD_SECRET,url=process.env.REWARD_URL,ads=!!(secret?.length>=32&&url?.startsWith('https://'))
const limits=new Map()
setInterval(()=>limits.clear(),60000).unref()
module.exports=app=>{
 app.post('/club/:op',require('express').json({limit:'2kb'}),async(r,res)=>{
 const op=r.params.op,{name,password,f,picks,code,ticket,event}=r.body||{}
 const bad=error=>res.status(400).json({error})
 res.set('Cache-Control','no-store')
 let u=user(r)
 if(op==='reward'){
 if(!ads||typeof event!=='string'||!event||typeof ticket!=='string')return bad('Invalid reward')
 const sig=crypto.createHmac('sha256',secret).update(JSON.stringify([ticket,event])).digest()
 const given=Buffer.from(r.get('X-Signature')||'','hex')
 if(given.length!==32||!crypto.timingSafeEqual(sig,given))return bad('Invalid signature')
 }else if(!['https://','http://'].some(x=>r.headers.origin===x+r.headers.host))return bad('Open the game on its server')
 if(op==='login'||op==='register'){
 const ip=r.ip,n=limits.get(ip)||0;limits.set(ip,n+1)
 if(n>=30)return bad('Try again in a minute')
 if(typeof name!=='string'||!/^\w{3,20}$/.test(name)||typeof password!=='string'||password.length<8||password.length>128)return bad('Use 3–20 letters, digits or underscores and an 8–128 character password.')
 u=name.toLowerCase()
 const row=sql('SELECT p FROM players WHERE u=?').get(u),salt=row?.p.slice(0,32)||token()
 const digest=salt+(await require('util').promisify(crypto.scrypt)(password,salt,64)).toString('hex')
 if(op==='register'){
 if(!sql('INSERT OR IGNORE INTO players VALUES(?,?,?)').run(u,digest,'{"owned":[],"progress":{},"starters":[]}').changes)return bad('Name taken')
 }else if(row?.p!==digest)return bad('Check your username and password')
 const id=token()
 sql('INSERT INTO sessions VALUES(?,?,?)').run(hash(id),u,Date.now()+2592000000)
 res.cookie('efir',id,{httpOnly:true,sameSite:'lax',secure:r.headers.origin.startsWith('https:'),maxAge:2592000000})
 }
 if(op==='logout'){sql('DELETE FROM sessions WHERE id=?').run(sid(r));res.clearCookie('efir');return res.json({})}
 db.exec('BEGIN IMMEDIATE')
 try{
 if(op==='reward'){
 const row=sql('SELECT * FROM rewards WHERE id=?').get(ticket)
 if(!row||!cost[row.f]||row.event||row.expires<Date.now()||!sql('UPDATE OR IGNORE rewards SET event=? WHERE id=?').run(event,ticket).changes)return bad('Expired or duplicate')
 const d=get(row.u),i=row.f
 if(!d.owned.includes(i)){d.progress[i]=(d.progress[i]||0)+1;if(d.progress[i]>=cost[i])d.owned.push(i);save(row.u,d)}
 return res.json({ok:true})
 }
 if(!u)return res.json({})
 const d=get(u)
 if(op==='choose'){
 if(d.owned.length||!Array.isArray(picks)||picks.length!==3||new Set(picks).size!==3||!picks.every(i=>Number.isInteger(i)&&Number.isInteger(cost[i])))return bad('Choose three eligible fighters once')
 d.starters=picks;d.owned=[...picks];save(u,d)
 }
 if(op==='redeem'){
 const id=hash(String(code).trim().toUpperCase()),c=sql('SELECT f FROM codes WHERE id=? AND used IS NULL').get(id)
 if(!d.owned.length||!c)return bad('Invalid or used code')
 if(d.owned.includes(c.f))return bad('Already owned. Code still valid.')
 sql('UPDATE codes SET used=? WHERE id=?').run(u,id);d.owned.push(c.f);save(u,d)
 }
 if(op==='watch'){
 if(!ads||!d.owned.length||!Number.isInteger(f)||!cost[f]||d.owned.includes(f))return bad('Reward unavailable')
 const id=token(),target=new URL(url);target.searchParams.set('ticket',id)
 sql('INSERT INTO rewards VALUES(?,?,?,?,NULL)').run(id,u,f,Date.now()+900000)
 return res.json({url:target.href})
 }
 res.json({...d,u,cost,ads})
 }catch(e){db.exec('ROLLBACK');throw e}finally{if(db.isTransaction)db.exec('COMMIT')}
 })
 return r=>get(user(r)||'')?.owned||[]
}
