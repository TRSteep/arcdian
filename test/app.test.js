const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const id='1.000,1.000'
const city={name:'City',lat:1,lon:1,labels:{en:{name:'City'}}}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
function start({locations=[city],quota=false,offline=false}={}){
  const nodes={},calls=[]
  function node(){return {firstChild:{append(){}},append(){},add(){},replaceChildren(){},setAttribute(){}}}
  const get=q=>nodes[q]??=node()
  const storage={cities:JSON.stringify(locations),[id]:'{',selected:'{',
    getItem(k){return this[k]},setItem(k,v){if(quota)throw Error('quota');this[k]=v}}
  const response={count:144,offline}
  const context={document:{documentElement:{},querySelector:get,createElement:node,getElementById:get},
    window:{scrollTo(){}},Option:class{},navigator:{language:'en'},localStorage:storage,
    setInterval(){},setTimeout,clearTimeout,Android:{
      locate(n){calls.push('location');context.receive(n,'')},
      query(n,type){
        calls.push(type)
        if(response.offline)return context.receive(n,'')
        const time=Array.from({length:response.count},(_,i)=>Math.floor(Date.now()/86400000)*86400+i*3600)
        const hourly={time,temperature_2m_icon_seamless:time.map(()=>5),
          weather_code_icon_seamless:time.map(()=>3),precipitation_probability_icon_seamless:time.map(()=>0)}
        context.receive(n,JSON.stringify(type==='weather'?{hourly,timezone:'UTC'}:[]))
      }
    }}
  vm.createContext(context)
  for(const f of ['core','locales','app'])vm.runInContext(fs.readFileSync('assets/'+f+'.js','utf8'),context)
  return {get,calls,context,storage,response}
}
test('permission denial never starts IP lookup',async()=>{
  const {calls,get}=start({locations:[]})
  await tick()
  assert.deepEqual(calls,['location'])
  await get('#byIp').onclick()
  assert.deepEqual(calls,['location','ip'])
})
test('corrupt cache recovers, short response keeps days and does not trigger a request storm',async()=>{
  const {context,storage,get,response,calls}=start({locations:[null,city]})
  await tick()
  assert.match(get('#home').innerHTML,/Overcast/)
  assert.equal(JSON.parse(storage[id]).hours.length,144)
  response.count=24
  await context.refresh(true)
  assert.match(get('#home').innerHTML,/previous forecast/)
  for(let n=0;n<6;n++)await context.refresh()
  assert.equal(calls.length,4)
  response.count=144
  await context.refresh(true)
  assert.doesNotMatch(get('#home').innerHTML,/previous forecast/)
  response.offline=true
  await context.refresh(true)
  assert.match(get('#home').innerHTML,/Overcast/)
})
test('storage quota keeps favorites and shows a warning',async()=>{
  const {get,storage}=start({quota:true})
  await tick()
  assert.match(get('#home').innerHTML,/Overcast/)
  assert.equal(get('#storageNotice').hidden,false)
  assert.deepEqual(JSON.parse(storage.cities),[city])
})
test('offline retries back off and manual retry recovers',async()=>{
  const {context,calls,response,get}=start({offline:true})
  await tick()
  for(let i=0;i<6;i++)await context.refresh()
  assert.deepEqual(calls,['weather'])
  response.offline=false
  await context.refresh(true)
  assert.match(get('#home').innerHTML,/Overcast/)
})
