'use strict'

// Opt-in for two friends. Keep the ordered server stream as a backup, and
// race only input, tick and latency packets against the direct data channel.
// Draft, start, pause and other control messages must pass through the server.
class DuelPath {
  constructor(link,host,deliver){
    this.link=link
    this.host=host
    this.deliver=deliver
    this.sent=0
    this.received=0
    this.waiting=new Map()
    this.candidates=[]
    this.signaling=Promise.resolve()
  }
  start(){
    this.link.send(['fast-link','hello'])
  }
  stop(){
    this.closed=true
    this.pc?.close()
    this.channel=null
    this.waiting.clear()
  }
  async signal(type,data){
    if(this.closed||this.failed)return
    if(type==='hello'&&!this.pc){
      const pc=this.pc=new RTCPeerConnection({
        iceServers:[{urls:'stun:stun.cloudflare.com:3478'},{urls:'stun:stun.l.google.com:19302'}]
      })
      pc.onicecandidate=event=>{
        if(event.candidate&&!this.closed)this.link.send(['fast-link','ice',event.candidate.toJSON()])
      }
      if(this.host){
        this.attach(pc.createDataChannel('duel',{ordered:true}))
        await pc.setLocalDescription(await pc.createOffer())
        if(!this.closed)this.link.send(['fast-link','offer',pc.localDescription])
      }else pc.ondatachannel=e=>this.attach(e.channel)
      return
    }
    const pc=this.pc
    if(!pc)return
    if(type==='ice'){
      if(pc.remoteDescription)await pc.addIceCandidate(data)
      else if(this.candidates.length<64)this.candidates.push(data)
    }else if(type===(this.host?'answer':'offer')&&!pc.remoteDescription){
      await pc.setRemoteDescription({type,sdp:data.sdp})
      for(const candidate of this.candidates)await pc.addIceCandidate(candidate)
      this.candidates=[]
      if(!this.host){
        await pc.setLocalDescription(await pc.createAnswer())
        if(!this.closed)this.link.send(['fast-link','answer',pc.localDescription])
      }
    }
  }
  attach(channel){
    if(this.closed||this.channel||channel.label!=='duel')return channel.close()
    this.channel=channel
    channel.onmessage=event=>{
      if(this.closed||typeof event.data!=='string'||event.data.length>256)return
      let packet
      try{packet=JSON.parse(event.data)}catch{return}
      if(!Array.isArray(packet))return
      const kind=packet[0]
      if(kind!=='ping'&&kind!=='pong'&&!(this.host?kind==='input':kind===0||kind===1))return
      this.accept(packet,true)
    }
  }
  send(data){
    if(!this.pc)return this.link.send(data)
    const packet=[...data,{order:++this.sent}]
    const ch=this.channel
    if(ch?.readyState==='open'&&ch.bufferedAmount<4096&&
       [0,1,'input','ping','pong'].includes(data[0])){
      try{ch.send(JSON.stringify(packet))}catch{/* Server copy still follows. */}
    }
    this.link.send(packet)
  }
  receive(packet){
    if(this.closed||!Array.isArray(packet))return
    if(packet[0]==='fast-link'){
      this.signaling=this.signaling.then(()=>this.signal(packet[1],packet[2])).catch(()=>{
        this.failed=true
        this.pc?.close()
      })
    }else this.accept(packet,false)
  }
  accept(packet,direct){
    const seq=packet[packet.length-1]?.order
    if(!Number.isSafeInteger(seq)){
      if(!direct)this.deliver(packet,false)
      return
    }
    if(seq<=this.received||seq>this.received+256)return
    // An early direct frame may have overtaken a server-only pause or start.
    if(!this.waiting.has(seq))this.waiting.set(seq,[packet.slice(0,-1),direct])
    while(this.waiting.has(this.received+1)){
      const next=this.waiting.get(++this.received)
      this.waiting.delete(this.received)
      this.deliver(...next)
    }
  }
}

if(typeof module!=='undefined')module.exports=DuelPath
