const crypto=require('node:crypto')
const {validatePreferences}=require('./public/preferences')
const {Pool}=require('pg')
if(!process.env.DATABASE_URL) throw Error('Set DATABASE_URL to the Supabase session pooler URI')
const uri=new URL(process.env.DATABASE_URL)
const config={max:5,connectionTimeoutMillis:10000}
if(/\.supabase\.(com|co)$/.test(uri.hostname)){
 // pg can replace the entire TLS configuration with URI options.
 for(const key of ['ssl','sslmode','sslrootcert','sslcert','sslkey','sslnegotiation'])uri.searchParams.delete(key)
 const root=require('node:fs').readFileSync(__dirname+'/supabase-ca.crt','utf8')
 config.ssl={rejectUnauthorized:true,ca:[...require('node:tls').rootCertificates,root]}
}
const db=new Pool({...config,connectionString:uri.href})
db.on('error',()=>console.error('Database connection lost'))
const token=()=>crypto.randomBytes(16).toString('hex'),hash=x=>crypto.createHash('sha256').update(x).digest('hex')
const names='Iyes Mohammed Ahmed Yacine Adam Michael Medjo Moayad Abdallah Rayen Amine Carlo RayenB Sems Hassan Lassaad Fahd'.split(' '),cost=[null,3,3,3,4,4,5,4,4,6,7,6,7,null,8,null,null]
if(require.main===module){
 const f=names.findIndex(n=>n.toLowerCase()===process.argv[2]?.toLowerCase())
 if(f<0)throw Error('Choose '+names.join(', '))
 const code=token().slice(0,20).toUpperCase()
 db.query('INSERT INTO efir.codes(id,f) VALUES($1,$2)',[hash(code),f])
 .then(()=>console.log(names[f],code))
 .catch(()=>{console.error('Code creation failed');process.exitCode=1})
 .finally(()=>db.end())
}
const sid=r=>hash(r.headers.cookie?.match(/(?:^|; *)efir=([a-f0-9]{32})(?:;|$)/)?.[1]||'')
async function user(r){
 const result=await db.query('SELECT u FROM efir.sessions WHERE id=$1 AND expires>$2',[sid(r),Date.now()])
 return result.rows[0]?.u
}
async function transaction(fn){
 const client=await db.connect()
 try{
  await client.query('BEGIN')
  const value=await fn((q,...args)=>client.query(q,args))
  await client.query('COMMIT')
  return value
 }catch(e){
  await client.query('ROLLBACK')
  throw e
 }finally{client.release()}
}
const secret=process.env.REWARD_SECRET,url=process.env.REWARD_URL,ads=!!(secret?.length>=32&&url?.startsWith('https://'))
const limits=new Map()
setInterval(()=>limits.clear(),60000).unref()
module.exports=app=>{
 app.post('/club/:op',require('express').json({limit:'2kb'}),async(r,res)=>{
 const op=r.params.op,{name,password,f,picks,code,ticket,event}=r.body||{}
 const bad=error=>res.status(400).json({error})
 res.set('Cache-Control','no-store')
 let u=await user(r)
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
 const row=(await db.query('SELECT p FROM efir.players WHERE u=$1',[u])).rows[0],salt=row?.p.slice(0,32)||token()
 const digest=salt+(await require('util').promisify(crypto.scrypt)(password,salt,64)).toString('hex')
 if(op==='register'){
 if(!(await db.query('INSERT INTO efir.players(u,p) VALUES($1,$2) ON CONFLICT DO NOTHING',[u,digest])).rowCount)return bad('Name taken')
 }else if(row?.p!==digest)return bad('Check your username and password')
 const id=token()
 await db.query('INSERT INTO efir.sessions VALUES($1,$2,$3)',[hash(id),u,Date.now()+2592000000])
 res.cookie('efir',id,{httpOnly:true,sameSite:'lax',secure:r.headers.origin.startsWith('https:'),maxAge:2592000000})
 }
 if(op==='logout'){await db.query('DELETE FROM efir.sessions WHERE id=$1',[sid(r)]);res.clearCookie('efir');return res.json({})}

 if(op==='preferences'){
  if(!u||u!==r.body.account)return res.status(401).json({error:'Sign in again to save settings.'})
  const patch=validatePreferences(r.body.changes)
  if(!patch)return bad('Invalid settings')
  // Merge only the changed keys. Concurrent saves and unlocks share this row.
  const updated=await db.query(`UPDATE efir.players SET data=jsonb_set(
    data,'{preferences}',COALESCE(data->'preferences','{}'::jsonb) || $1::jsonb
  ) WHERE u=$2`,[JSON.stringify(patch),u])
  if(updated.rowCount!==1)return bad('Account unavailable')
  return res.json({ok:true})
 }

 if(!u&&op!=='reward')return res.json({})
 if(op==='ranking'){
  const rows=await db.query(`SELECT u, coalesce((data->>'wins')::int,0) AS wins,
   coalesce((data->>'losses')::int,0) AS losses FROM efir.players
   WHERE data ? 'wins' OR data ? 'losses'
   ORDER BY wins DESC, losses ASC, u LIMIT 100`)
  return res.json({rows:rows.rows})
 }
 const result=await transaction(async query=>{
  let i
  if(op==='reward'){
   const claimed=await query('UPDATE efir.rewards SET event=$1 WHERE id=$2 AND event IS NULL AND expires>$3 RETURNING u,f',event,ticket,Date.now())
   if(!claimed.rowCount)return {error:'Expired or duplicate'}
   u=claimed.rows[0].u
   i=claimed.rows[0].f
   if(!cost[i])throw Error('Invalid reward fighter')
  }
  const d=(await query('SELECT data FROM efir.players WHERE u=$1 FOR UPDATE',u)).rows[0].data
  if(op==='choose'){
   if(d.owned.length||!Array.isArray(picks)||picks.length!==3||new Set(picks).size!==3||!picks.every(k=>Number.isInteger(k)&&cost[k]))return {error:'Choose three eligible fighters once'}
   d.starters=picks
   d.owned=[...picks]
  }
  if(op==='redeem'){
   const id=hash(String(code).trim().toUpperCase())
   const c=(await query('SELECT f FROM efir.codes WHERE id=$1 AND used IS NULL FOR UPDATE',id)).rows[0]
   if(!d.owned.length||!c)return {error:'Invalid or used code'}
   if(d.owned.includes(c.f))return {error:'Already owned. Code still valid.'}
   await query('UPDATE efir.codes SET used=$1 WHERE id=$2',u,id)
   d.owned.push(c.f)
  }
  if(op==='watch'){
   if(!ads||!d.owned.length||!Number.isInteger(f)||!cost[f]||d.owned.includes(f))return {error:'Reward unavailable'}
   const id=token(),target=new URL(url)
   target.searchParams.set('ticket',id)
   await query('INSERT INTO efir.rewards(id,u,f,expires) VALUES($1,$2,$3,$4)',id,u,f,Date.now()+900000)
   return {url:target.href}
  }
  if(op==='reward'&&!d.owned.includes(i)){
   d.progress[i]=(d.progress[i]||0)+1
   if(d.progress[i]>=cost[i])d.owned.push(i)
  }
  if(['choose','redeem','reward'].includes(op))await query('UPDATE efir.players SET data=$1 WHERE u=$2',JSON.stringify(d),u)
  return op==='reward'?{ok:true}:{...d,u,cost,ads}
 })
 return result.error?bad(result.error):res.json(result)
 })
 app.use('/club',(err,req,res,next)=>{
  if(err.code==='23505')return res.status(400).json({error:'Duplicate reward'})
  console.error('Club request failed',err.code)
  res.status(503).json({error:'Club unavailable. Try again later.'})
 })
 const ownership=async r=>{
  const u=await user(r)
  if(!u)return []
  r.playerName=u
  return (await db.query('SELECT data FROM efir.players WHERE u=$1',[u])).rows[0]?.data.owned||[]
 }
 ownership.record=(winner,loser)=>db.query(`UPDATE efir.players SET data=data ||
   CASE WHEN u=$1 THEN jsonb_build_object('wins',coalesce((data->>'wins')::int,0)+1)
   ELSE jsonb_build_object('losses',coalesce((data->>'losses')::int,0)+1) END
   WHERE u IN ($1,$2)`,[winner,loser])
 return ownership
}
