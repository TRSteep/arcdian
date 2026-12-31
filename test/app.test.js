const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm'),fs=require('node:fs')
const id='1.000,1.000'
const city={name:'City',lat:1,lon:1,labels:{en:{name:'City'}}}
const tick=()=>new Promise(resolve=>setImmediate(resolve))
function start({locations=[city],quota=false,offline=false}={}){
  const nodes={},calls=[]
  function node(){
    return {
      children:[],style:{},firstChild:{style:{},append(){}},
      classList:{add(){},remove(){}},offsetHeight:80,
      append(child){this.lastChild=child},
      add(){},setAttribute(){},
      replaceChildren(...rows){this.children=rows;rows.forEach(row=>row.parentNode=this)},
      insertBefore(item,before){
        this.children.splice(this.children.indexOf(item),1)
        this.children.splice(before?this.children.indexOf(before):this.children.length,0,item)
      },
      get nextElementSibling(){return this.parentNode.children[this.index+1]},
      get previousElementSibling(){return this.parentNode.children[this.index-1]},
      get index(){return this.parentNode.children.indexOf(this)},
      getBoundingClientRect(){
        if(!this.parentNode)return {top:100,bottom:100+80*this.children.length}
        const shift=parseFloat(this.style.transform?.slice(11))||0
        const top=100+80*this.index+shift
        return {top,bottom:top+80}
      }
    }
  }
  const get=q=>nodes[q]??=node()
  const storage={cities:JSON.stringify(locations),[id]:'{',selected:'{',
    getItem(k){return this[k]},setItem(k,v){if(quota)throw Error('quota');this[k]=v}}
  const response={count:144,offline}
  const context={document:{documentElement:{},querySelector:get,createElement:node,getElementById:get},
    window:{scrollTo(){},innerHeight:600},requestAnimationFrame(fn){context.frame=fn},cancelAnimationFrame(){},Option:class{},navigator:{language:'en'},localStorage:storage,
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
test('empty list opens cities without requests and location is opt-in',async()=>{
  const {calls,get}=start({locations:[]})
  await tick()
  assert.equal(get('#places').hidden,false)
  assert.equal(get('#home').hidden,true)
  assert.deepEqual(calls,[])
  await get('#locate').onclick()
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

function touch(x,y){
  return {touches:[{clientX:x,clientY:y}],preventDefault(){this.blocked=true}}
}
const savedCities=['Z','B','A'].map((name,i)=>({lat:i+1,lon:1,name,labels:{en:{name}}}))
test('swipe reveals delete without removing, vertical scrolling stays native',async()=>{
  const {context,get,storage}=start({locations:savedCities})
  await tick()
  context.places()
  const row=get('#saved').children[0],b=row.firstChild
  b.ontouchstart(touch(150,140))
  const scroll=touch(146,180)
  b.ontouchmove(scroll)
  assert.ok(!scroll.blocked)
  b.ontouchstart(touch(150,140))
  b.ontouchmove(touch(65,142))
  const end=touch()
  b.ontouchend(end)
  assert.ok(end.blocked)
  assert.equal(vm.runInContext('openedRow',context),row)
  assert.equal(JSON.parse(storage.cities).length,3)
  row.lastChild.onclick()
  assert.deepEqual(JSON.parse(storage.cities).map(c=>c.name),['B','A'])
  assert.equal(JSON.parse(storage.selected),'2.000,1.000')
})
test('hold and drag starts with the visible sorted order and saves manual order',async()=>{
  const {context,get,storage}=start({locations:savedCities})
  await tick()
  context.places()
  context.changeOrder('byCity')
  let hold
  context.setTimeout=fn=>{hold=fn}
  const list=get('#saved'),b=list.children[0].firstChild
  assert.deepEqual(list.children.map(r=>r.city.name),['A','B','Z'])
  b.ontouchstart(touch(150,140))
  hold()
  context.drawSaved()
  b.ontouchmove(touch(150,225))
  context.frame()
  b.ontouchend(touch())
  assert.equal(storage.cityOrder,'manual')
  assert.deepEqual(JSON.parse(storage.cities).map(c=>c.name),['B','A','Z'])
  const last=list.children[2].firstChild
  last.ontouchstart(touch(150,300))
  hold()
  last.ontouchmove(touch(150,140))
  context.frame()
  last.ontouchcancel()
  assert.deepEqual(list.children.map(r=>r.city.name),['B','A','Z'])
})

test('countdown text uses the selected language and duration units',()=>{
  const {context,get}=start({locations:[]})
  const label=(event,minutes)=>context.sunCountdown({event,minutes})
  assert.equal(label('untilSet',125),'Sunset in 2 h 5 min')
  assert.equal(label('untilRise',7),'Sunrise in 7 min')
  get('#language').value='ru'
  get('#language').onchange()
  assert.equal(label('untilRise',125),'До восхода 2 ч 5 мин')
  assert.equal(label('untilSet',1560),'До заката 1 д 2 ч')
})
