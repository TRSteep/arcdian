'use strict'
const $=q=>document.querySelector(q)
const preferred=navigator.language.split('-')[0]
let lang=localStorage.language||preferred
if(!Object.prototype.hasOwnProperty.call(locales,lang))lang='en'
let L=locales[lang]
const picker=$('#language')
for(const [code,labels] of Object.entries(locales))picker.add(new Option(labels.language,code))
function translate(){
  document.documentElement.lang=lang
  picker.value=lang
  $('#return').setAttribute('aria-label',L.back)
  $('h1').textContent=L.cities
  $('input').placeholder=L.find
  $('input').setAttribute('aria-label',L.find)
  $('form button').textContent=L.search
  $('#locate').textContent='◎　'+L.locate
  $('#places h2').textContent=L.favorites
}
translate()
picker.onchange=()=>{
  lang=picker.value
  localStorage.language=lang
  L=locales[lang]
  searchToken++;locationToken++
  $('#results').replaceChildren()
  $('#hint').textContent=''
  translate()
  places()
}
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const deg=v=>valid(v)?Math.round(v)+'°':'—'
const lineIcon=path=>`<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
const listIcon=lineIcon('M8 6H21M8 12H21M8 18H21M3 6h.2M3 12h.2M3 18h.2')
const reloadIcon=lineIcon('M20 10a8 8 0 1 0 -1 7 M20 4v6h-6')
const metricIcons=['M9 14V5a3 3 0 1 1 6 0v9a5 5 0 1 1-6 0M12 10v8','M3 8h10a3 3 0 1 0-3-3M2 12h17a3 3 0 1 0-2-5M5 16h8a3 3 0 1 1-3 3','M12 2Q5 11 5 15a7 7 0 1 0 14 0Q19 11 12 2M9 15q0 3 3 3'].map(lineIcon)
function condition(c){
  if(c==null)return L.unknown
  if(c<=3)return [L.clear,L.fair,L.part,L.cloud][c]
  if(c<50)return L.fog
  if(c>=95)return c===95?L.thunder:L.hail
  if(c>=85||c>=70&&c<80)return L.snow
  if([56,57,66,67].includes(c))return L.ice
  return c<60?L.drizzle:c>=80?L.showers:c===65?L.heavy:L.rain
}
function icon(h){
  const c=h.code, rain=c>=50, snow=(c>=70&&c<80)||(c>=85&&c<95), fog=c===45||c===48
  const solar=h.day?`<circle cx="32" cy="32" r="15" fill="#ffc654"/><g stroke="#ffda77" stroke-width="3.8" stroke-linecap="round">${Array.from({length:8},(_,i)=>`<path d="M32 6v5" transform="rotate(${i*45} 32 32)"/>`).join('')}</g>`:
   '<path fill="#ffe1a1" d="M39 9a23 23 0 1 0 16 34A24 24 0 0 1 39 9"/><path fill="#fff" d="M48 11l2 7 7 2-7 2-2 7-2-7-7-2 7-2Z"/>'
  return `<svg viewBox="0 0 64 64" role="img" aria-label="${condition(c)}">
    ${c==null?'':c===0?solar:c!==3&&!fog&&c<95?`<g transform="translate(0 -3) scale(.76)">${solar}</g>`:''}
    ${c>0?`<g transform="translate(0 ${rain||fog?-5:2})"><path fill="#a3c5e1" d="M14 49a11 11 0 1 1 4-21a16 16 0 0 1 31 3a9 9 0 1 1 0 18Z"/><path fill="#edf7ff" d="M22 49a10 10 0 0 1 0-20a15 15 0 0 1 29 3a8.5 8.5 0 0 1 0 17Z"/></g>`:''}
    ${fog?'<path stroke="#bdd6e7" stroke-width="3" stroke-linecap="round" d="M8 49h38M18 56h39"/>':''}
    ${rain?c>=95?'<path fill="#ffcc57" d="M32 37h12L34 49h7L23 64l6-14h-6Z"/>':snow?
    [19,33,47].map(x=>`<path stroke="#d4f5ff" stroke-width="2" transform="translate(${x} 54)" d="M0-6V6M-5-3L5 3M-5 3L5-3"/>`).join(''):
    '<path stroke="#61cfff" stroke-width="4" stroke-linecap="round" d="M22 50l-4 7M36 50l-5 10M50 50l-4 7"/>':''}
  </svg>`
}
function dial({today,h,t}){
  const f=today.max===today.min ? .5 : (t-today.min)/(today.max-today.min)
  const a=Math.PI*f
  return `<svg class="dial" viewBox="0 0 350 198">
  <defs><linearGradient id="heat">${Array.from({length:21},(_,i)=>{
    const offset=(1-Math.cos(Math.PI*i/20))/2
    return `<stop offset="${offset}" stop-color="${thermal(today.min+(today.max-today.min)*i/20)}"/>`
  }).join('')}</linearGradient></defs>
  <path d="M20 176A155 155 0 0 1 330 176" fill="none" stroke="url(#heat)" stroke-width="11" stroke-linecap="round"/>
  ${Array.from({length:31},(_,i)=>`<path d="M175 35v${i%5?4:9}" transform="rotate(${i*6-90} 175 176)" stroke="#d6f3ff" opacity="${i%5?.32:.65}" stroke-width="1.4"/>`).join('')}
  <circle cx="${175-155*Math.cos(a)}" cy="${176-155*Math.sin(a)}" r="10" fill="${thermal(t)}" stroke="white" stroke-width="4"/>
  <g transform="translate(143 43)">${icon(h).replace('<svg ','<svg width="64" height="64" ')}</g>
  <g text-anchor="middle" fill="white"><text x="179" y="158" font-size="66" font-weight="500" letter-spacing="-3">${deg(t)}</text>
  <text x="175" y="185" font-size="15" fill="#d7eafe">↓ ${deg(today.min)}　 ↑ ${deg(today.max)}</text></g></svg>`
}
function chart({today,h}){
  const x=i=>i*55+28, w=today.hours.length*55, y=t=>67-33*(t-today.min)/Math.max(1,today.max-today.min)
  const path=today.hours.map((v,i)=>(i?'L':'M')+x(i)+' '+y(v.t)).join(' ')
  return `<div class="scroll"><svg width="${w}" height="140">
  <defs><linearGradient id="sea" x2="0" y2="1"><stop stop-color="#6bdbff" stop-opacity=".29"/><stop offset="1" stop-color="#6bdbff" stop-opacity="0"/></linearGradient></defs>
  <path d="${path} V91 H28 Z" fill="url(#sea)"/><path d="${path}" stroke="#75ddfa" stroke-width="2.4" fill="none"/>
  ${today.hours.map((v,i)=>`<g transform="translate(${x(i)} 0)" text-anchor="middle" fill="#effaff" font-size="14">
  ${h===v?'<rect x="-25" y="0" width="50" height="138" rx="15" fill="#8adeff" opacity=".12"/>':''}
  <circle cy="${y(v.t)}" r="${h===v?5:3}" fill="${h===v?'#ffcc70':'#acedef'}"/>
  <text y="${y(v.t)-12}">${deg(v.t)}</text>
  ${icon(v).replace('<svg ','<svg x="-15" y="80" width="30" height="30" ')}
  <text y="129" font-size="12" fill="${h===v?'#8de8ff':'#bdd1e6'}">${h===v?L.now:v.time.slice(11)}</text></g>`).join('')}</svg></div>`
}
function future(days){
  const min=Math.min(...days.map(d=>d.min)),range=Math.max(1,Math.max(...days.map(d=>d.max))-min)
  return days.map((d,i)=>{
    const label=new Date(d.date+'T12:00Z').toLocaleDateString(lang,{weekday:'short',day:'numeric',month:'short',timeZone:'UTC'})
    return `<div class="line"><span>${i?label:L.tomorrow}</span>${icon(d.rep)}<i>${deg(d.min)}</i>
    <div class="scale"><span style="left:${(d.min-min)*100/range}%;width:${(d.max-d.min)*100/range}%"></span></div><b>${deg(d.max)}</b></div>`
  }).join('')
}

const pending=new Map(),loading=new Set(),errors=new Set()
const defaults=()=>[
  ['Europe/Moscow',L.Moscow,55.7558,37.6173],
  ['Europe/London',L.London,51.5074,-.1278],
  ['America/New_York',L.New_York,40.7128,-74.006],
  ['Asia/Tokyo',L.Tokyo,35.6762,139.6503],
  ['Europe/Istanbul',L.Istanbul,41.0082,28.9784],
  ['Asia/Yekaterinburg',L.Yekaterinburg,56.84,60.61],
  ['Asia/Almaty',L.Almaty,43.24,76.89],
  ['Europe/Minsk',L.Minsk,53.9,27.56],
  ['Asia/Tbilisi',L.Tbilisi,41.72,44.79],
  ['Asia/Yerevan',L.Yerevan,40.18,44.51],
  ['Asia/Dubai',L.Dubai,25.2,55.27],
  ['Asia/Bangkok',L.Bangkok,13.75,100.5]
]
let seq=0,locationToken=0,searchToken=0
function ask(type,value='',city={}){
  return new Promise((resolve,reject)=>{
    const id=++seq
    const timer=setTimeout(()=>receive(id,''),type==='locate'?60000:20000)
    pending.set(id,raw=>{
      clearTimeout(timer)
      try{resolve(JSON.parse(raw))}catch{reject(Error(L.service))}
    })
    if(type==='locate')Android.locate(id,lang)
    else Android.query(id,type,value,city.lat||0,city.lon||0,lang)
  })
}
function receive(id,raw){pending.get(id)?.(raw);pending.delete(id)}
const key=c=>c.lat.toFixed(3)+','+c.lon.toFixed(3)
const read=k=>JSON.parse(localStorage.getItem(k)||'null')
let cities=read('cities')||[],city=cities.find(c=>key(c)===read('selected'))||cities[0]
function info(c){
  if(c.source)return L[c.source]+(c.country?' · '+c.country:'')
  return c.info
}
function save(){
  localStorage.setItem('cities',JSON.stringify(cities))
  localStorage.setItem('selected',JSON.stringify(city?key(city):null))
}
function render(){
  if(!city)return
  const id=key(city),data=read(id),now=Date.now(),s=data&&summary(data,city,now)
  const busy=loading.has(id), failed=errors.has(id)
  let html=`<header><button id="menu" aria-label="${L.cities}">${listIcon}</button>
  <button id="city">${esc(city.name)} ﹀<small>${s?new Date(s.local.slice(0,10)+'T12:00Z').toLocaleDateString(lang,{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})+' · '+s.local.slice(11):esc(info(city))}</small></button>
  <button id="reload" class="${busy?'busy':''}" aria-label="${L.reload}">${reloadIcon}</button></header>`
  if(!s)html+=`<div class="empty">${icon({code:2,day:true})}<h2>${busy?L.loading:L.noData}</h2>${busy?'':`<p>${L.connection}</p><button class="primary" id="retry">${L.retry}</button>`}</div>`
  else{
    const {h,obs,days,today}=s
    const dir=valid(h.dir)?L.compass.split(' ')[Math.round(h.dir/45)%8]:''
    const metrics=[[L.feels,deg(h.feel)],[L.wind,valid(h.wind)?dir+' '+h.wind.toLocaleString(lang,{maximumFractionDigits:1})+' '+L.unit:'—'],[L.humidity,valid(h.humidity)?Math.round(h.humidity)+'%':'—']]
    const temps=h.temps.filter(valid),delta=Math.max(...temps)-Math.min(...temps)
    const stamp=localTime(data.zone,data.at)
    html+=`${failed||now-data.at>3600000?'<p class="warn">'+L.cache+' '+stamp.slice(8,10)+'.'+stamp.slice(5,7)+' '+stamp.slice(11)+'</p>':''}
    ${dial(s)}<div class="condition">${condition(h.code)}</div>
    <div class="stats">${metrics.map(([label,value],i)=>`<div>${metricIcons[i]}<small>${label}</small>${value}</div>`).join('')}</div>
    <section><div class="row"><h2>${L.today}</h2><span class="muted">°C</span></div>${chart(s)}</section>
    <section class="future"><h2>${L.next}</h2>${future(days)}${days.length<3?`<p>${L.partial}</p>`:''}</section>
    <details><summary>${temps.length} ${L.models}${obs?' · '+L.station+' '+esc(obs.icaoId):''}</summary>
    <p>${h.temps.map((v,i)=>['GFS','ECMWF','ICON'][i]+' '+deg(v)).join(' · ')}<br>
    ${temps.length>1?L.spread+' '+delta.toLocaleString(lang,{minimumFractionDigits:1,maximumFractionDigits:1})+' °C. ':''}${L.median}
    ${obs?L.report+' '+esc(obs.icaoId)+' ('+deg(obs.temp)+', '+Math.round(obs.km)+' '+L.km+', '+Math.floor(obs.age)+' '+L.age+'). '+L.weight:L.noReport}
    ${L.chart}</p>
    <p>${esc(info(city))} · ${esc(data.zone)}<br>${L.coords} ${id}</p></details>
    <footer>${L.updated} ${stamp.slice(11)} ${L.local}<br>Open-Meteo.com · GeoNames · NOAA / AWC<br>arcdian 0.2 β</footer>`
  }
  const pos=$('.scroll')?.scrollLeft, opened=$('details')?.open
  $('#home').innerHTML=html
  $('#menu').onclick=$('#city').onclick=places
  $('#reload').onclick=()=>refresh(true)
  if($('#retry'))$('#retry').onclick=()=>refresh(true)
  if(s){
    $('details').open=!!opened
    $('.scroll').scrollLeft=pos??Math.max(0,todayIndex(s)*55-70)
  }
}
function todayIndex(s){return s.today.hours.indexOf(s.h)}
function updateView(id){
  if(!$('#places').hidden){
    const tile=document.getElementById('wx-'+id)
    if(!tile)return
    const data=read(id),c=cities.find(v=>key(v)===id)
    const s=data&&c&&summary(data,c,Date.now())
    const stale=errors.has(id)||(data&&Date.now()-data.at>3600000)
    tile.innerHTML=s?`${icon(s.h)}<span>${deg(s.t)}<small>${stale?L.saved:condition(s.h.code)}</small></span>`:
      (loading.has(id)?'…':'—')
  }else if(city&&key(city)===id)render()
}
let scanning=false
async function refresh(force=false){
  if($('#places').hidden){
    if(city)await fetchCity(city,force)
    return
  }
  cities.forEach(c=>updateView(key(c)))
  if(scanning)return
  scanning=true
  try{
    const queue=cities.slice()
    async function worker(){
      while(queue.length&&!$('#places').hidden){
        const c=queue.shift()
        if(cities.some(v=>key(v)===key(c)))await fetchCity(c,false)
      }
    }
    await Promise.all([worker(),worker()])
  }finally{scanning=false}
}
async function fetchCity(c,force){
  const id=key(c),old=read(id)
  if(loading.has(id)||(!force&&old&&Date.now()-old.at<900000&&summary(old,c,Date.now()))){
    updateView(id)
    return
  }
  loading.add(id);errors.delete(id);updateView(id)
  try{
    const metar=ask('metar','',c).catch(()=>[])
    const data=parse(await ask('weather','',c))
    data.at=Date.now()
    if(!summary(data,c,data.at))throw Error()
    if(!cities.some(v=>key(v)===id))return
    localStorage.setItem(id,JSON.stringify(data))
    updateView(id)
    const rows=await metar
    data.stations=Array.isArray(rows)?rows.map(({icaoId,lat,lon,temp,obsTime,elev})=>({icaoId,lat,lon,temp,obsTime,elev})):[]
    if(cities.some(v=>key(v)===id))localStorage.setItem(id,JSON.stringify(data))
    else localStorage.removeItem(id)
  }catch{errors.add(id)}
  finally{
    loading.delete(id)
    updateView(id)
  }
}
function select(c){
  locationToken++;searchToken++
  if(!cities.some(v=>key(v)===key(c)))cities.push(c)
  else cities=cities.map(v=>key(v)===key(c)?c:v)
  city=c;save()
  $('#places').hidden=true;$('#home').hidden=false
  $('#home').innerHTML=''
  $('#hint').textContent='';$('#results').innerHTML='';$('input').value=''
  window.scrollTo(0,0);refresh()
}
function row(c,remove){
  const box=document.createElement('div')
  box.className='place'+(city&&key(city)===key(c)?' active':'')
  box.innerHTML=`<button>${esc(c.name)}<small>${esc(info(c))}</small></button>`
  box.firstChild.onclick=()=>select(c)
  if(remove){
    const tile=document.createElement('span')
    tile.id='wx-'+key(c)
    tile.className='weather'
    box.firstChild.innerHTML='<span>'+box.firstChild.innerHTML+'</span>'
    box.firstChild.append(tile)
    const b=document.createElement('button')
    b.textContent='×';b.setAttribute('aria-label',L.remove+' '+c.name)
    b.onclick=()=>{
      if(b.textContent==='×'){b.textContent=L.confirm;b.style.fontSize='14px';return}
      cities=cities.filter(v=>key(v)!==key(c))
      localStorage.removeItem(key(c))
      if(city&&key(city)===key(c))city=cities[0]
      save();places()
    }
    box.append(b)
  }
  return box
}
function places(){
  $('#home').hidden=true;$('#places').hidden=false;$('#return').hidden=!city
  $('#saved').replaceChildren(...cities.map(c=>row(c,true)))
  refresh()
  if(!cities.length)$('#saved').textContent=L.choose
  window.scrollTo(0,0)
}
function back(){
  if(!$('#places').hidden&&city)select(city)
  else Android.exit()
}
$('#return').onclick=back
$('form').onsubmit=async e=>{
  e.preventDefault()
  const q=$('input').value.trim(),r=$('#results'),token=++searchToken
  locationToken++;$('#hint').textContent=''
  if(q.length<2){r.textContent=L.short;return}
  $('input').blur();r.textContent=L.looking
  try{
    const data=await ask('search',q)
    if(token!==searchToken)return
    r.replaceChildren(...(data.results||[]).map(v=>row({lat:v.latitude,lon:v.longitude,name:v.name,info:[v.admin1,v.country].filter(Boolean).join(', ')})))
    if(!r.children.length)r.textContent=L.missing
  }catch{if(token===searchToken)r.textContent=L.offline}
}
async function locate(){
  const token=++locationToken,hint=$('#hint')
  hint.textContent=L.locating
  let c
  try{c=await ask('locate');c.source='device';if(!c.name)c.name=L.here}
  catch{
    if(token!==locationToken)return
    hint.textContent=L.ipLookup
    try{
      const p=await ask('ip')
      if(p.success&&p.city)c={lat:p.latitude,lon:p.longitude,name:p.city,source:'ip',country:p.country}
    }catch{}
  }
  if(token!==locationToken)return
  if(c&&valid(c.lat)&&valid(c.lon))select(c)
  else {
    hint.textContent=L.failed
    const match=defaults().find(([zone])=>zone===Intl.DateTimeFormat().resolvedOptions().timeZone)
    if(match){
      const [,name,lat,lon]=match
      hint.textContent=L.zone
      hint.append(row({name,lat,lon,source:'select'}))
    }
  }
}
$('#locate').onclick=locate
if(city)select(city)
else{
  places()
  if(!localStorage.asked){localStorage.asked='yes';locate()}
}
setInterval(()=>{if(!document.hidden)refresh()},60000)
