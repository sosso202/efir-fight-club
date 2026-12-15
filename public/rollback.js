'use strict'

// Both players run this same 60 Hz timeline. All frame indices are per match.
// Transport delivers each sender's inputs once, in sequence.
class Rollback {
  constructor({host,delay,send,save,restore,step,checksum}){
    Object.assign(this,{host,delay,send,save,restore,step,checksum})
    this.frame=0
    this.sent=0
    this.known=0
    this.remoteHeld=0
    this.local=new Map()
    this.remote=new Map()
    this.history=new Map()
    this.dirty=Infinity
    this.blocked=false
    this.rollbacks=0
    this.depth=0
    this.peerLead=0
    this.checks=new Map()
  }
  receive(n,mask,lead){
    if(n!==this.known||n>this.frame+48||!Number.isInteger(mask)||mask<0||mask>511)return
    if(Number.isInteger(lead)&&Math.abs(lead)<=48)this.peerLead=lead
    this.remote.set(n,mask)
    this.known++
    this.remoteHeld=mask&31
    const past=this.history.get(n)
    if(past?.state&&past.mask!==mask)this.dirty=Math.min(this.dirty,n)
  }
  publish(mask){
    const n=this.sent++
    this.local.set(n,mask)
    this.send(n,mask,this.frame-this.known)
  }
  run(replay){
    const n=this.frame,confirmed=n<this.known
    const local=this.local.get(n),remote=confirmed?this.remote.get(n):this.remoteHeld
    const state=confirmed?null:this.save()
    const effects=[]
    const blocked=this.step(this.host?local:remote,this.host?remote:local,confirmed,replay,effects)
    if(blocked){
      // Do not start a KO or cutscene until the decisive input is known.
      this.restore(state)
      this.blocked=true
      return false
    }
    this.blocked=false
    const hash=(n+1)%60===0?this.checksum():null
    this.history.set(n,{state,mask:remote,effects,hash})
    this.frame++
    return true
  }
  settle(){
    if(this.dirty<this.frame){
      const target=this.frame
      this.frame=this.dirty
      this.depth=target-this.frame
      this.rollbacks++
      this.restore(this.history.get(this.frame).state)
      this.dirty=Infinity
      for(let n=this.frame;n<target;n++)this.history.delete(n)
      while(this.frame<target&&this.run(true)){}
    }
    for(const [n,entry] of this.history){
      if(n>=this.known)break
      this.history.delete(n)
      this.remote.delete(n)
      this.local.delete(n)
      for(const effect of entry.effects)effect()
      if(entry.hash!==null)this.checks.set(n,entry.hash)
    }
  }
  tick(read){
    if(this.frame>=this.known+8||this.blocked&&this.frame>=this.known)return false
    while(this.sent<this.frame+this.delay)this.publish(0)
    if(this.sent===this.frame+this.delay)this.publish(read())
    const advanced=this.run(false)
    this.settle()
    return advanced
  }
  // At a pause both peers agree to drain all already transmitted inputs.
  drain(end){
    if(!Number.isSafeInteger(end)||end<this.sent||end>this.frame+48)return
    while(this.sent<end)this.publish(0)
    this.settle()
    while(this.frame<end&&this.frame<this.known)this.run(false)
    this.settle()
  }
}
if(typeof module!=='undefined')module.exports=Rollback
