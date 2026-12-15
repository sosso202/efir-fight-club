const {test}=require('node:test')
const assert=require('node:assert/strict')
const Rollback=require('../public/rollback')

function duel(host,delay=1){
  let state={p:0,q:0,hits:0}
  const sounds=[],sent=[]
  const rb=new Rollback({
    host,delay,send:(...args)=>sent.push(args),save:()=>({...state}),restore:s=>{state=s},
    checksum:()=>JSON.stringify(state),
    step(a,b,confirmed,replay,effects){
      state.p+=a&1
      state.q+=b&1
      if(a&32||b&32){
        const index=++state.hits
        effects.push(()=>sounds.push(index))
      }
      return state.hits>=4&&!confirmed
    }
  })
  return {rb,sent,sounds,get state(){return state}}
}

test('both sides match the same input history under delay, jitter and bursts',()=>{
  const a=duel(true,1),b=duel(false,2)
  function deliver(to,from,lag){
    while(from.sent.length>lag)to.rb.receive(...from.sent.shift())
    to.rb.settle()
  }
  for(let t=0;t<300;t++){
    deliver(a,b,t%9)
    deliver(b,a,t%6)
    for(const peer of [a,b]){
      peer.rb.tick(()=>((t%13<6)?1:0)|(t%40===5?32:0))
      assert(peer.rb.history.size<=8)
    }
  }
  const end=Math.max(a.rb.sent,b.rb.sent)
  for(const peer of [a,b])peer.rb.drain(end)
  deliver(a,b,0);deliver(b,a,0)
  for(const peer of [a,b]){
    peer.rb.drain(end)
    assert.equal(peer.rb.frame,end)
    assert(peer.rb.rollbacks>0)
    assert.deepEqual(peer.sounds,Array.from({length:peer.state.hits},(_,i)=>i+1))
  }
  assert.deepEqual(a.state,b.state)
  assert.deepEqual(a.rb.checks,b.rb.checks)
})

test('an absent peer caps prediction, then late input corrects without duplicate attacks',()=>{
  const {rb,sent,sounds}=duel(true)
  for(let i=0;i<30;i++)rb.tick(()=>1)
  assert.equal(rb.frame,8)
  assert.equal(sent.length,9)
  rb.receive(0,33,0)
  rb.receive(0,33,0)
  rb.settle()
  assert.equal(rb.depth,8)
  assert.deepEqual(sounds,[1])
  for(let i=1;i<8;i++)rb.receive(i,1,0)
  rb.settle()
  assert.deepEqual(sounds,[1])
  assert.equal(rb.history.size,0)
})
