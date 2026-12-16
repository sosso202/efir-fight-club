'use strict'

const preferenceDefaults=Object.freeze({
  quality:'auto',size:'100',opacity:'88',flip:false,music:true,voices:true,
  vibrate:true,blood:true,sound:true,crowd:true,
  ai:true,difficulty:'normal',dummy:'stand',training:false,infinite:false,boxes:false,speed:1,fighterSize:1,gravity:2000
})

function validatePreferences(patch){
  if(!patch||typeof patch!=='object'||Array.isArray(patch)||!Object.keys(patch).length)return null
  for(const [k,v] of Object.entries(patch)){
    if(!Object.hasOwn(preferenceDefaults,k))return null
    if(k==='quality'){
      if(!['eco','auto','high'].includes(v))return null
    }else if(k==='size'||k==='opacity'){
      if(typeof v!=='string'||!/^\d{2,3}$/.test(v)||+v<(k==='size'?70:25)||+v>100)return null
    }else if(k==='difficulty'){
      if(!['easy','normal','hard','expert'].includes(v))return null
    }else if(k==='dummy'){
      if(!['stand','block','attack'].includes(v))return null
    }else if(typeof preferenceDefaults[k]==='number'){
      const [min,max,step]={speed:[.5,2,.05],fighterSize:[.6,1.5,.05],gravity:[800,4000,50]}[k]
      if(!Number.isFinite(v)||v<min||v>max||Math.abs(Math.round(v/step)*step-v)>1e-6)return null
    }else if(typeof v!=='boolean')return null
  }
  return patch
}

if(typeof module!=='undefined')module.exports={validatePreferences}

// Cache only unsent changes, under the active account. Never send them under
// another tab's login if the shared session cookie has changed.
function preferenceSync(apply,status){
  let current
  const read=k=>{try{return validatePreferences(JSON.parse(localStorage.getItem(k)))}catch{return null}}
  function cache(state){
    try{
      if(Object.keys(state.pending).length)localStorage.setItem(state.key,JSON.stringify(state.pending))
      else localStorage.removeItem(state.key)
    }catch{}
  }
  function schedule(state,delay){
    clearTimeout(state.timer)
    state.timer=setTimeout(()=>flush(state),delay)
  }
  async function flush(state=current){
    if(!state||state!==current)return
    clearTimeout(state.timer)
    if(state.saving)return state.saving
    if(!Object.keys(state.pending).length)return
    const changes={...state.pending}
    state.saving=(async()=>{
      try{
        const result=await fetch('/club/preferences',{
          method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
          body:JSON.stringify({account:state.u,changes})
        })
        if(!result.ok||!(await result.json()).ok)throw Error()
        if(state!==current)return
        for(const [k,v] of Object.entries(changes))if(state.pending[k]===v)delete state.pending[k]
        cache(state)
        state.retry=1000
        status.textContent=Object.keys(state.pending).length?'Saving…':'Saved to account'
        return true
      }catch{
        if(state!==current)return
        status.textContent='Settings not synced. Retrying…'
        schedule(state,state.retry)
        state.retry=Math.min(state.retry*2,30000)
        return false
      }
    })()
    const success=await state.saving
    state.saving=null
    if(success&&Object.keys(state.pending).length)await flush(state)
  }
  function load(account,restoreLegacy){
    clearTimeout(current?.timer)
    current=null
    status.textContent=''
    const prefs=validatePreferences(account.preferences)||{}
    if(account.u){
      const key='efirPending:'+account.u
      const pending=read(key)||{}
      // Only the player already signed in on upgrade inherits device settings.
      const legacy=restoreLegacy&&!account.preferences?read('efirOptions'):null
      current={u:account.u,key,pending:{...legacy,...pending},retry:1000}
      if(legacy)cache(current)
    }
    if(restoreLegacy)try{localStorage.removeItem('efirOptions')}catch{}
    apply({...preferenceDefaults,...prefs,...current?.pending})
    if(current)flush()
  }
  function change(k,v){
    if(!current||!validatePreferences({[k]:v}))return
    current.pending[k]=v
    cache(current)
    status.textContent='Saving…'
    schedule(current,180)
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
  window.addEventListener('pagehide',()=>flush())
  window.addEventListener('online',()=>flush())
  return {load,change,flush}
}
