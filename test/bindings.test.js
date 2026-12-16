const test=require('node:test')
const assert=require('node:assert/strict')
const {validatePreferences}=require('../public/preferences')
test('local bindings reserve pause and restart, allow separate controllers and prevent shared keyboard conflicts',()=>{
  const keys=Array.from('ABCDEFGHIJKL',c=>'Key'+c)
  const other=Array.from('MNOPQSTUVWXY',c=>'Key'+c)
  const buttons=[0,1,2,3,4,5,6,7,8,10,11,12]
  const patch={bindings:[keys,other,buttons,buttons],padForP1:true}
  assert.equal(validatePreferences(patch),patch)
  for(const k of ['KeyR','KeyA','Escape','KeyN','Enter',null]){
    other[0]=k
    assert.equal(validatePreferences(patch),null)
  }
  other[0]='ArrowDown'
  for(const n of [1,9,16,-1,0.5,'x']){
    buttons[0]=n
    assert.equal(validatePreferences(patch),null)
  }
  assert.equal(validatePreferences({bindings:[]}),null)
})
