const {test}=require('node:test')
const assert=require('node:assert/strict')
const DuelPath=require('../public/duel')
const {validatePreferences}=require('../public/preferences')

test('private room accepts the first copy in order across server-only controls and failures',()=>{
  const server=[],direct=[],played=[]
  const sender=new DuelPath({send:p=>server.push(p)},true,()=>{})
  const receiver=new DuelPath({},false,p=>played.push(p))
  sender.pc={}
  sender.attach({label:'duel',readyState:'open',bufferedAmount:0,send:s=>direct.push(s)})
  receiver.attach({label:'duel'})
  const deliver=i=>receiver.channel.onmessage({data:direct[i]})
  const start=['start',1,2,0],first=['input',1,0,32],repeat=['input',1,1,0]
  sender.send(start)
  sender.send(first)
  sender.send(repeat)
  deliver(0)
  deliver(1)
  assert.deepEqual(played,[])
  receiver.receive(server[0])
  assert.deepEqual(played,[start,first,repeat])
  receiver.receive(server[1])
  receiver.receive(server[2])
  sender.send(['pause'])
  sender.send(['resume'])
  sender.send(repeat)
  sender.channel.readyState='closed'
  sender.send(repeat)
  for(const packet of server.slice(3))receiver.receive(packet)
  deliver(2)
  assert.deepEqual(played,[start,first,repeat,['pause'],['resume'],repeat,repeat])
})

test('guest taps are processed once and the direct link cannot start a match',()=>{
  const played=[]
  const host=new DuelPath({},true,p=>played.push(p))
  host.attach({label:'duel'})
  host.channel.onmessage({data:JSON.stringify(['start',0,0,0,{order:1}])})
  const tap=['input',32,1,{order:1}]
  host.channel.onmessage({data:JSON.stringify(tap)})
  host.receive(tap)
  assert.deepEqual(played,[['input',32,1]])
})

test('the settings endpoint only accepts known preferences in range',()=>{
  const good={sound:false,quality:'eco',size:'70',gravity:1200,opacity:'100'}
  assert.deepEqual(validatePreferences(good),good)
  for(const changes of [null,[],{}, {owned:[1]}, {progress:{}}, {quality:'fast'}, {opacity:'12'},
      {gravity:825}, {fighterSize:10}, {flip:'false'}, {...good,starters:[1,3,4]}]){
    assert.equal(validatePreferences(changes),null)
  }
})
