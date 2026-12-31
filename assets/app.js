'use strict'
const $=q=>document.querySelector(q)
const volatile=new Map()
function getStored(k){
  if(volatile.has(k))return volatile.get(k)
  try{return localStorage.getItem(k)}catch{return null}
}
function store(k,value){
  try{
    localStorage.setItem(k,value)
    volatile.delete(k)
  }catch{
    volatile.set(k,value)
    $('#storageNotice').hidden=false
    $('#storageNotice').textContent=L.storage
  }
}
const preferred=navigator.language.split('-')[0]
let lang=getStored("language")||preferred
if(!Object.prototype.hasOwnProperty.call(locales,lang))lang='en'
let L=locales[lang]
const picker=$('#language')
const sortModes=['manual','timezone','byCity','byCountry']
let sortMode=sortModes.includes(getStored('cityOrder'))?getStored('cityOrder'):'manual'
let gesture=null,openedRow=null,redrawPending=false
for(const [code,labels] of Object.entries(locales))picker.add(new Option(labels.language,code))
function translate(){
  document.documentElement.lang=lang
  picker.value=lang
  $('#return').setAttribute('aria-label',L.back)
  $('h1').textContent=L.cities
  $('input').placeholder=L.find
  $('input').setAttribute('aria-label',L.find)
  for(const [id,label] of [['#search',L.search],['#locate',L.locate],['#byIp',L.useIp]]){
    $(id).setAttribute('aria-label',label)
    $(id).title=label
  }
  $('#privacy').textContent=L.privacy
  $('#sort').setAttribute('aria-label',L.sort)
  $('#sort').replaceChildren(...sortModes.map(mode=>new Option(L[mode],mode)))
  $('#sort').value=sortMode
}
translate()
picker.onchange=()=>{
  lang=picker.value
  store('language',lang)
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
    [56,57,66,67].includes(c)?'<path fill="#94e6ff" d="M20 46Q9 61 20 61Q31 61 20 46"/><path stroke="#fff" stroke-width="2.6" d="M41 46v17M34 50l14 9M34 59l14-9"/>':
    c<60?'<g fill="#a5ecff"><circle cx="19" cy="51" r="2.6"/><circle cx="32" cy="51" r="2.6"/><circle cx="45" cy="51" r="2.6"/><circle cx="25" cy="60" r="2.6"/><circle cx="39" cy="60" r="2.6"/></g>':
    '<path stroke="#61cfff" stroke-width="4" stroke-linecap="round" d="M22 50l-4 7M36 50l-5 10M50 50l-4 7"/>':''}
  </svg>`
}
function arcPoint(t){
  const angle=dialDegrees(t)*Math.PI/180
  return [175+155*Math.sin(angle),176-155*Math.cos(angle)]
}
// One gradient per arc segment keeps the colours continuous below the horizontal.
function temperatureArc(min,max){
  let defs='',track='',active=''
  for(let i=1;i<stops.length;i++){
    const from=stops[i-1][0],to=stops[i][0]
    const [x1,y1]=arcPoint(from),[x2,y2]=arcPoint(to)
    defs+=`<linearGradient id="heat${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">
      <stop stop-color="${thermal(from)}"/><stop offset="1" stop-color="${thermal(to)}"/></linearGradient>`
    const segment=(a,b)=>`<path d="M${arcPoint(a)} A155 155 0 0 1 ${arcPoint(b)}" stroke="url(#heat${i})"/>`
    track+=segment(from,to)
    const start=Math.max(from,min),end=Math.min(to,max)
    if(end>start)active+=segment(start,end)
  }
  return `<defs>${defs}</defs><g fill="none" stroke-width="11" stroke-linecap="round"><g opacity=".26">${track}</g>${active}</g>`
}
function marker(x,y,color){
  return `<circle cx="${x}" cy="${y}" r="7" fill="${color}" stroke="white" stroke-width="3"/>`
}
function sunPoint(fraction,r=174){
  return [175-r*Math.cos(Math.PI*fraction),176-r*Math.sin(Math.PI*fraction)]
}
function solarArc(sun){
  const [x,y]=sunPoint(sun.position)
  const inBlue=sun.fraction===null&&sun.blueBands.some(b=>b.start<=sun.position&&sun.position<=b.end)
  const elapsed=`M175 176 L${sunPoint(midnightLeft-.01,200)} A200 200 0 ${sun.position-midnightLeft+.01>1?1:0} 1 ${sunPoint(sun.position,200)} Z`
  const arc=(a,b)=>`M${sunPoint(a)} A174 174 0 ${b-a>1?1:0} 1 ${sunPoint(b)}`
  // Flat caps keep each colour inside its computed interval, even on short arcs.
  const segment=(a,b,color,width)=>`<path d="${arc(a,b)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="butt"/>`
  const daylight=sun.daylight.map(([a,b])=>segment(a,b,'url(#daylight)',5)).join('')
  const horizons=sun.daylight.flat().filter(f=>f===0||f===1).map(f=>
    `<path d="M${sunPoint(f,168)} L${sunPoint(f,180)}" stroke="#142a43" stroke-width="2"/>`
  ).join('')
  const middle=Math.min(1,.68+Math.max(...sun.heights)/90)
  const gradients=[]
  const bands=sun.bands.map(({start,end},i)=>{
    const [x1,y1]=sunPoint(start),[x2,y2]=sunPoint(end)
    const colors=start<=0&&end>=1?['#ff642e','#ffe48a','#ff642e']:
      start<=0?['#ff5724','#ff9f21','#ffe176']:['#ffe176','#ff9f21','#ff5724']
    gradients.push(`<linearGradient id="gold${i}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">
      <stop stop-color="${colors[0]}"/><stop offset=".5" stop-color="${colors[1]}"/><stop offset="1" stop-color="${colors[2]}"/>
    </linearGradient>`)
    return segment(start,end,`url(#gold${i})`,7)
  }).join('')
  const blue=sun.blueBands.map(b=>segment(b.start,b.end,'#48d9ff',7)).join('')
  const blueLabels=sun.blueBands.flatMap(b=>[[b.start,b.since],[b.end,b.until]])
    .filter(([f])=>f>midnightLeft&&f<midnightRight&&f!==0&&f!==1)
    .map(([f,time])=>{
    const left=f<=.5
    const [px,py]=sunPoint(f,188)
    const tx=left?Math.max(-10,px-5):Math.min(360,px+5)
    const ty=f<0||f>1?Math.max(205,Math.min(246,py+4)):Math.min(156,py+4)
    return `<g fill="#8ceaff" font-size="13" font-weight="600" text-anchor="${left?'end':'start'}" role="img" aria-label="${L.blueHour} ${time}">
      <path d="M${sunPoint(f,167)} L${sunPoint(f,182)}" stroke="#92eeff" stroke-width="2.5" stroke-linecap="round"/>
      <text x="${tx}" y="${ty}">${time}</text>
    </g>`
  }).join('')
  const dividers=sun.bands.flatMap(b=>[[b.start,b.since],[b.end,b.until]])
    .filter(([f])=>f>midnightLeft&&f<midnightRight&&f!==0&&f!==1)
    .map(([f,time])=>{
      const [tx,ty]=sunPoint(f,191)
      const left=f<=.5
      const labelX=left?Math.max(-10,tx-5):Math.min(360,tx+5)
      return `<path d="M${sunPoint(f,167)} L${sunPoint(f,181)}" stroke="#142a43" stroke-width="5" stroke-linecap="round"/>
        <path d="M${sunPoint(f,168)} L${sunPoint(f,180)}" stroke="#ffe1aa" stroke-width="2" stroke-linecap="round"/>
        <text x="${labelX}" y="${ty+4}" text-anchor="${left?'end':'start'}" fill="#ffcd76" font-size="13" font-weight="600">${time}</text>`
    }).join('')
  return `<g role="img" aria-label="${L.rise} ${sun.rise}, ${L.set} ${sun.set}">
    <defs>${gradients}<linearGradient id="daylight" gradientUnits="userSpaceOnUse" x1="1" y1="176" x2="349" y2="176">
      <stop stop-color="#ffaf50"/><stop offset=".5" stop-color="#fff8d9" stop-opacity="${middle}"/><stop offset="1" stop-color="#ffaf50"/>
    </linearGradient><linearGradient id="night" gradientUnits="userSpaceOnUse" x1="0" y1="176" x2="0" y2="263">
      <stop stop-color="#a499ec"/><stop offset="1" stop-color="#5065ac"/>
    </linearGradient>
    <mask id="sunProgress" maskUnits="userSpaceOnUse" x="-15" y="-15" width="380" height="300">
      <rect x="-15" y="-15" width="380" height="300" fill="white" opacity=".34"/>
      <path d="${elapsed}" fill="white"/>
    </mask></defs>
    <g mask="url(#sunProgress)">
    <g fill="none" stroke-linecap="round" stroke-width="5">
      <path d="${arc(midnightLeft,midnightRight)}" stroke="url(#night)"/>
      ${daylight}
    </g>
    ${bands}${blue}
    </g>
    ${dividers}${blueLabels}${horizons}
    <circle cx="${x}" cy="${y}" r="12" fill="#12263c" stroke="${inBlue?'#50ddff':'none'}" stroke-width="2.5"/>
    <circle cx="${x}" cy="${y}" r="8" fill="#ff6800" stroke="white" stroke-width="3"/>
    <g fill="#ffdc92" font-size="13" font-weight="600">
      <text x="-12" y="181" text-anchor="end">${sun.reversed?sun.set:sun.rise}</text><text x="362" y="181">${sun.reversed?sun.rise:sun.set}</text>
      <text x="9" y="268" text-anchor="end" fill="#becbff">00:00</text><text x="341" y="268" fill="#becbff">00:00</text>
    </g>
  </g>`
}
function sunCountdown({event,minutes}){
  const days=Math.floor(minutes/1440),hours=Math.floor(minutes/60)%24
  const parts=[]
  if(days)parts.push(days+' '+L.dayShort)
  if(hours||days)parts.push(hours+' '+L.hourShort)
  if(!days)parts.push(minutes%60+' '+L.minuteShort)
  return L[event].replace('{time}',parts.join(' '))
}
function dial({today,h,t},sun){
  const [x,y]=arcPoint(t)
  return `<svg class="dial" viewBox="-53 -27 456 320">
  ${solarArc(sun)}
  ${temperatureArc(today.complete?today.min:0,today.complete?today.max:0)}
  <g fill="#d7eafe" font-size="14" text-anchor="middle">
    <text x="64" y="181">−30°</text><text x="286" y="181">+30°</text>
    <text x="49" y="283">−50°</text><text x="301" y="283">+50°</text>
  </g>
  ${Array.from({length:41},(_,i)=>`<path d="M175 35v${i%5?4:9}" transform="rotate(${i*6-120} 175 176)" stroke="#d6f3ff" opacity="${i%5?.32:.65}" stroke-width="1.4"/>`).join('')}
  ${marker(x,y,thermal(t))}
  <g transform="translate(143 43)">${icon({...h,day:sun.fraction!==null}).replace('<svg ','<svg width="64" height="64" ')}</g>
  <g text-anchor="middle" fill="white"><text x="179" y="158" font-size="66" font-weight="500" letter-spacing="-3">${deg(t)}</text>
  <text x="175" y="185" font-size="15" fill="#d7eafe">↓ ${deg(today.complete?today.min:null)}　 ↑ ${deg(today.complete?today.max:null)}</text>
  <text x="175" y="218" font-size="18" font-weight="500">${condition(h.code)}</text>
  <text x="175" y="245" fill="#d7eafe" font-size="14">${L.sunHeight} ${sun.altitude.toLocaleString(lang,{maximumFractionDigits:1})}°</text>
  ${sun.countdown?`<text x="175" y="266" fill="#ffcd76" font-size="14" font-weight="500">${esc(sunCountdown(sun.countdown))}</text>`:''}
  ${sun.polar?`<text x="175" y="286" fill="#d7eafe" font-size="13">${L[sun.polar]}</text>`:''}</g></svg>`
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
  <text y="129" font-size="12" fill="${h===v?'#8de8ff':'#bdd1e6'}">${h===v?L.now:esc(v.time.slice(11))}</text></g>`).join('')}</svg></div>`
}
function notices(d){
  const notes=[]
  if(d.partial)notes.push(L.partial)
  if(d.mixed)notes.push(L.mixed)
  for(const w of d.rep.warnings)notes.push(esc(w.time)+' · '+condition(w.code)+' · '+L.conflict)
  return notes.length?'<div class="notice">'+notes.join('<br>')+'</div>':''
}
function future(days){
  if(!days.length)return ''
  const {low,high,percent,gradient}=forecastScale(days)
  const headings=`<div class="line headings"><span>07:00–19:00</span><span>${L.precip}</span><div class="range"><i>↓ ${L.low}</i><b>↑ ${L.high}</b></div></div>`
  return `<div style="--zero:${percent(0)}%;--gradient:linear-gradient(90deg,${gradient})">`+headings+days.map(d=>{
    const date=new Date(d.date+'T12:00Z')
    const label=d.tomorrow?L.tomorrow:date.toLocaleDateString(lang,{weekday:'long',timeZone:'UTC'})
    const stamp=date.toLocaleDateString(lang,{day:'numeric',month:'short',timeZone:'UTC'})
    const lo=percent(d.min),hi=percent(d.max)
    const chance=valid(d.rep.probability)?Math.round(d.rep.probability)+'%':'—'
    return `<div class="line"><span>${label}<small>${stamp}</small></span>
      <span class="chance">${icon(d.rep)}<small>${chance}</small></span>
      <div class="range"><i aria-label="${L.low} ${deg(d.complete?d.min:null)}">${deg(d.complete?d.min:null)}</i><b aria-label="${L.high} ${deg(d.complete?d.max:null)}">${deg(d.complete?d.max:null)}</b>
      <div class="scale"><span style="display:${d.complete?'block':'none'};clip-path:inset(0 min(${100-hi}%,calc(100% - ${lo}% - 2px)) 0 min(${lo}%,calc(100% - 2px)) round 4px)"></span></div></div></div>${notices(d)}`
  }).join('')
    +`<div class="line axis"><div class="range"><span>−${-low}°</span><span>0°</span><span>+${high}°</span></div></div></div>`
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
function ask(type,value='',city={},language=lang){
  return new Promise((resolve,reject)=>{
    const id=++seq
    const timer=setTimeout(()=>{Android.cancel?.(id);receive(id,'')},type==='locate'?60000:20000)
    pending.set(id,raw=>{
      clearTimeout(timer)
      try{
        const result=JSON.parse(raw)
        if(result?.requestError)reject(Object.assign(Error(result.requestError),{retry:result.retry}))
        else resolve(result)
      }catch{reject(Error(L.service))}
    })
    if(type==='locate')Android.locate(id,lang)
    else Android.query(id,type,value,city.lat||0,city.lon||0,language)
  })
}
function receive(id,raw){pending.get(id)?.(raw);pending.delete(id)}
const key=c=>c.lat.toFixed(3)+','+c.lon.toFixed(3)
function read(k){
  try{
    const item=JSON.parse(getStored(k)||'null')
    if(k==='cities')return Array.isArray(item)?item.filter(validCity):[]
    if(k==='selected')return typeof item==='string'?item:null
    return item&&validCache(item)?item:null
  }catch{return null}
}
function validCity(c){
  return c&&typeof c.name==='string'&&c.name.trim()&&valid(c.lat)&&Math.abs(c.lat)<=90&&valid(c.lon)&&Math.abs(c.lon)<=180&&
    (c.info==null||typeof c.info==='string')&&(!c.labels||Object.values(c.labels).every(v=>v&&typeof v.name==='string'))
}
const selected=read('selected')
let cities=read('cities')||[],city=cities.find(c=>key(c)===selected)||cities[0]
const labelFor=c=>c.labels?.[lang]?.name||c.name
function countryFor(c){
  return c.labels?.[lang]?.country||c.country||Object.values(c.labels||{}).find(v=>v.country)?.country||
    (c.info?.includes(', ')?c.info.split(', ').pop():'')
}
function cityLabel(v){
  return {name:v.name,info:[v.admin1,v.country].filter(Boolean).join(', '),country:v.country}
}
function distance(c,v){
  return 111*Math.hypot(c.lat-v.latitude,(c.lon-v.longitude)*Math.cos(c.lat*Math.PI/180))
}
const translating=new Set()
let redrawTimer
function scheduleList(){
  clearTimeout(redrawTimer)
  redrawTimer=setTimeout(()=>{if(!$('#places').hidden)drawSaved()},100)
}
const translations=[]
let activeTranslations=0
function localize(c){
  if(c.labels?.[lang]||translations.includes(c))return
  if(c===city)translations.unshift(c)
  else translations.push(c)
  drainTranslations()
}
function drainTranslations(){
  while(activeTranslations<2&&translations.length){
    const c=translations.shift()
    if(!cities.includes(c))continue
    activeTranslations++
    translateCity(c).finally(()=>{activeTranslations--;drainTranslations()})
  }
}
async function translateCity(c){
  const language=lang, id=key(c), request=language+id
  if(c.labels?.[language]||translating.has(request))return
  translating.add(request)
  try{
    let v
    if(c.geoId)v=await ask('city',String(c.geoId),c,language)
    else{
      const response=await ask('search',c.name,c,language)
      const closest=rows=>(rows||[]).filter(r=>distance(c,r)<(c.source?25:1))
        .sort((a,b)=>distance(c,a)-distance(c,b))[0]
      v=closest(response.results)
      if(!v)v=closest((await ask('native',c.name,c,language)).results)
    }
    if(!v?.name||!cities.includes(c))return
    if(v.id)c.geoId=v.id
    if(v.timezone)c.zone=v.timezone
    c.labels={...c.labels,[language]:cityLabel(v)}
    save()
    if(language!==lang)return
    if(!$('#places').hidden&&sortMode!=='manual')return scheduleList()
    const caption=document.getElementById('label-'+id)
    if(caption)caption.innerHTML=cityCaption(c)
    if(city===c&&!$('#home').hidden)render()
  }catch{/* Keep the last known spelling offline. */}
  finally{translating.delete(request)}
}
function cityCaption(c){
  const subtitle=sortMode==='byCountry'&&cities.includes(c)?countryFor(c)||info(c):info(c)
  return `${esc(labelFor(c))}<small>${esc(subtitle)}</small>`
}
function info(c){
  const label=c.labels?.[lang]
  if(c.source)return L[c.source]+(c.country?' · '+(label?.country||c.country):'')
  return label?.info??c.info
}
function save(){
  store('cities',JSON.stringify(cities))
  store('selected',JSON.stringify(city?key(city):null))
}
function render(){
  if(!city)return
  const id=key(city),data=read(id),now=Date.now(),s=data&&summary(data,city,now)
  const busy=loading.has(id), failed=errors.has(id)
  let html=`<header><button id="menu" aria-label="${L.cities}">${listIcon}</button>
  <button id="city"><span class="cityName">${esc(labelFor(city))}<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg></span><small>${s?new Date(s.local.slice(0,10)+'T12:00Z').toLocaleDateString(lang,{weekday:'long',day:'numeric',month:'long',timeZone:'UTC'})+' · '+s.local.slice(11):esc(info(city))}</small></button>
  <button id="reload" class="${busy?'busy':''}" aria-label="${L.reload}">${reloadIcon}</button></header>`
  if(!s)html+=`<div class="empty">${icon({code:2,day:true})}<h2>${busy?L.loading:L.noData}</h2>${busy?'':`<p>${L.connection}</p><button class="primary" id="retry">${L.retry}</button>`}</div>`
  else{
    const {h,obs,days,today}=s
    const dir=valid(h.dir)?L.compass.split(' ')[Math.round(h.dir/45)%8]:''
    const metrics=[[L.feels,deg(h.feel)],[L.wind,valid(h.wind)?dir+' '+h.wind.toLocaleString(lang,{maximumFractionDigits:1})+' '+L.unit:'—'],[L.humidity,valid(h.humidity)?Math.round(h.humidity)+'%':'—']]
    const temps=h.temps.filter(valid),delta=Math.max(...temps)-Math.min(...temps)
    const stamp=localTime(data.zone,h.savedAt??data.at)
    html+=`${failed||h.savedAt||now-data.at>3600000?'<p class="warn">'+L.cache+' '+stamp.slice(8,10)+'.'+stamp.slice(5,7)+' '+stamp.slice(11)+'</p>':''}
    ${dial(s,solarDay(city,data.zone,now))}
    <div class="stats">${metrics.map(([label,value],i)=>`<div>${metricIcons[i]}<small>${label}</small>${value}</div>`).join('')}</div>
    <section><div class="row"><h2>${L.today}</h2><span class="muted">°C</span></div>${chart(s)}${notices(today)}</section>
    <section class="future"><h2>${L.next}</h2>${future(days)}<small class="legend">${L.peak}</small>${days.length<forecastDays?`<p>${L.partial}</p>`:''}</section>
    <details><summary>${temps.length} ${L.models}${obs?' · '+L.station+' '+esc(obs.icaoId):''}</summary>
    <p>${h.temps.map((v,i)=>{
      const code=h.codes?.[i]
      return ['GFS','ECMWF','ICON'][i]+' '+deg(v)+(valid(code)?' · '+condition(code)+' (WMO '+code+')':'')
    }).join('<br>')}<br>
    ${temps.length>1?L.spread+' '+delta.toLocaleString(lang,{minimumFractionDigits:1,maximumFractionDigits:1})+' °C. ':''}${L.median}
    ${obs?L.report+' '+esc(obs.icaoId)+' ('+deg(obs.temp)+', '+Math.round(obs.km)+' '+L.km+', '+Math.floor(obs.age)+' '+L.age+'). '+L.weight:L.noReport}
    ${L.chart}</p>
    <p>${L.chanceNote}</p>
    <p>${esc(info(city))} · ${esc(data.zone)}<br>${L.coords} ${id}</p></details>
    <footer>Open-Meteo.com · GeoNames · NOAA / AWC<br>Arcadian ${esc(Android.version?.()||"")}</footer>`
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
    const s=data&&c&&current(data,c,Date.now())
    const status=document.getElementById('status-'+id)
    const state=updateState(s?.h.savedAt??data?.at,Date.now(),loading.has(id),errors.has(id))
    const last=new Date(s?.h.savedAt??data?.at)
    const time=data?.at?last.toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}):''
    const date=time&&last.toDateString()!==new Date().toDateString()?last.toLocaleDateString(lang,{month:'short',day:'numeric'})+' ':''
    status.className='sync '+state
    status.textContent=L[state]+(time&&state!=='updating'?' · '+date+time:'')
    tile.innerHTML=s?`${icon(s.h)}<span>${deg(s.t)}<small>${condition(s.h.code)}</small></span>`:
      (loading.has(id)?'…':'—')
  }else if(city&&key(city)===id)render()
}
let scanning=false
async function refresh(force=false){
  if($('#places').hidden){
    if(city)await fetchCity(city,force)
    return
  }
  if(sortMode==='timezone')drawSaved()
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
const retries=new Map()
let weatherAfter=0,metarAfter=0
async function fetchCity(c,force){
  const id=key(c),old=read(id),now=Date.now(),retry=retries.get(id)
  const fresh=old&&now>=old.at&&now-old.at<refreshInterval&&current(old,c,now)
  if(loading.has(id)||now<weatherAfter||(!force&&(now<retry?.after||fresh))){
    updateView(id)
    return
  }
  loading.add(id);errors.delete(id);updateView(id)
  try{
    const data=parse(await ask('weather','',c))
    data.at=Date.now()
    if(!current(data,c,data.at))throw Error('Missing current hour')
    const saved=cities.find(v=>key(v)===id)
    if(!saved)return
    retries.delete(id)
    const merged=mergeForecast(old,data)
    merged.stations=old?.stations||[]
    store(id,JSON.stringify(merged))
    if(saved.zone!==data.zone){
      saved.zone=data.zone
      save()
      if(!$('#places').hidden&&sortMode==='timezone')scheduleList()
    }
    updateView(id)
    if(Date.now()<metarAfter)return
    const rows=await ask('metar','',c).catch(e=>{
      if(e.retry)metarAfter=Date.now()+e.retry
      return null
    })
    if(Array.isArray(rows)&&cities.includes(saved)){
      merged.stations=rows.filter(r=>typeof r?.icaoId==='string').map(({icaoId,lat,lon,temp,obsTime,elev})=>({icaoId,lat,lon,temp,obsTime,elev}))
      store(id,JSON.stringify(merged))
    }
  }catch(e){
    errors.add(id)
    const delay=Math.min(60*60000,(retry?.delay||60000)*2)
    if(e.retry)weatherAfter=Date.now()+e.retry
    retries.set(id,{delay,after:Date.now()+delay})
  }finally{
    loading.delete(id)
    updateView(id)
  }
}
function select(c){
  finishGesture(true)
  closeTrash()
  locationToken++;searchToken++
  if(!cities.some(v=>key(v)===key(c)))cities.push(c)
  else cities=cities.map(v=>key(v)===key(c)?c:v)
  city=c;save()
  $('#places').hidden=true;$('#home').hidden=false
  $('#home').innerHTML=''
  $('#hint').textContent='';$('#results').innerHTML='';$('input').value=''
  window.scrollTo(0,0);refresh()
  localize(c)
}
const trashWidth=68
function closeTrash(){
  if(!openedRow)return
  openedRow.classList.remove('open')
  openedRow=null
  if(redrawPending)scheduleList()
}
function openTrash(box){
  closeTrash()
  openedRow=box
  box.classList.add('open')
}
function dragFrame(){
  const g=gesture
  if(!g?.drag)return
  const {box,y,offset}=g
  const edge=64
  const speed=Math.min(14,Math.max(-14,(y<edge?y-edge:Math.max(0,y-window.innerHeight+edge))*.25))
  if(speed)window.scrollBy(0,speed)
  const list=box.parentNode
  const bounds=list.getBoundingClientRect()
  const top=Math.max(bounds.top,Math.min(bounds.bottom-box.offsetHeight,y-offset))
  const bottom=top+box.offsetHeight
  // Move neighbours so the touched element stays attached throughout the gesture.
  let next
  while((next=box.nextElementSibling)&&bottom>next.getBoundingClientRect().top+next.offsetHeight/2){
    list.insertBefore(next,box)
  }
  let prev
  while((prev=box.previousElementSibling)&&top<prev.getBoundingClientRect().bottom-prev.offsetHeight/2){
    list.insertBefore(prev,box.nextElementSibling)
  }
  g.shift+=top-box.getBoundingClientRect().top
  box.style.transform='translateY('+g.shift+'px)'
  g.frame=requestAnimationFrame(dragFrame)
}
function finishGesture(cancel){
  const g=gesture
  if(!g)return
  gesture=null
  clearTimeout(g.timer)
  const box=g.box
  if(g.drag){
    cancelAnimationFrame(g.frame)
    box.classList.remove('dragging')
    box.style.transform=''
    if(!cancel){
      cities=Array.from($('#saved').children,item=>item.city)
      save()
      changeOrder('manual')
    }else drawSaved()
  }else if(g.swipe){
    box.classList.remove('swiping')
    box.firstChild.style.opacity=''
    box.lastChild.style.transform=''
    if(!cancel&&g.distance>=trashWidth/2)openTrash(box)
    else closeTrash()
  }
  if(redrawPending&&!openedRow)scheduleList()
}
function bindCity(box,c){
  const button=box.firstChild
  box.city=c
  button.oncontextmenu=e=>e.preventDefault()
  button.ontouchstart=e=>{
    if(gesture||e.touches.length!==1){finishGesture(true);return}
    if(openedRow!==box)closeTrash()
    const {clientX:x,clientY:y}=e.touches[0]
    const g=gesture={box,x,y,startY:y,shift:0,initial:openedRow?trashWidth:0}
    if(cities.length<2)return
    g.timer=setTimeout(()=>{
      closeTrash()
      g.drag=true
      g.offset=g.y-box.getBoundingClientRect().top
      box.classList.add('dragging')
      dragFrame()
    },380)
  }
  // WebView must allow normal scrolling until a swipe or a hold wins.
  button.ontouchmove=e=>{
    const g=gesture
    if(!g||g.box!==box)return
    if(e.touches.length!==1)return finishGesture(true)
    const {clientX,clientY}=e.touches[0]
    g.y=clientY
    if(g.drag){e.preventDefault();return}
    const dx=clientX-g.x,dy=clientY-g.startY
    if(!g.swipe){
      if(Math.hypot(dx,dy)<8)return
      clearTimeout(g.timer)
      if(Math.abs(dy)>=Math.abs(dx))return finishGesture(true)
      g.swipe=true
      box.classList.add('swiping')
    }
    e.preventDefault()
    g.distance=Math.max(0,Math.min(trashWidth,g.initial-dx))
    button.style.opacity=String(1-g.distance/trashWidth*.18)
    box.lastChild.style.transform='translateX('+(trashWidth-g.distance)+'px)'
  }
  button.ontouchend=e=>{
    if(gesture?.box!==box)return
    if(gesture.drag||gesture.swipe)e.preventDefault()
    finishGesture(false)
  }
  button.ontouchcancel=()=>finishGesture(true)
  button.onclick=()=>openedRow===box?closeTrash():select(c)
  button.onkeydown=e=>{
    if(e.key==='Delete'){e.preventDefault();openTrash(box);box.lastChild.focus()}
    if(!e.altKey||!['ArrowDown','ArrowUp'].includes(e.key))return
    e.preventDefault()
    const rows=Array.from($('#saved').children)
    const from=rows.indexOf(box),to=from+(e.key==='ArrowDown'?1:-1)
    if(!rows[to])return
    rows.splice(from,1);rows.splice(to,0,box)
    cities=rows.map(item=>item.city)
    save();changeOrder('manual')
    $('#saved').children[to].firstChild.focus()
  }
}
function row(c,remove,clock){
  const box=document.createElement('div')
  box.className='place'+(city&&key(city)===key(c)?' active':'')
  box.innerHTML=`<button>${cityCaption(c)}</button>`
  box.firstChild.onclick=()=>select(c)
  if(remove){
    const tile=document.createElement('span')
    tile.id='wx-'+key(c)
    tile.className='weather'
    const local=sortMode==='timezone'?`<small class="clock">${clock?.text||'—'}</small>`:''
    box.firstChild.innerHTML=`<span><span id="label-${key(c)}">${box.firstChild.innerHTML}</span>${local}<small id="status-${key(c)}" class="sync"></small></span>`
    box.firstChild.append(tile)
    const b=document.createElement('button')
    b.className='trash'
    b.innerHTML=lineIcon('M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7')
    b.setAttribute('aria-label',L.remove+' '+labelFor(c))
    b.onfocus=()=>{if(openedRow!==box)openTrash(box)}
    b.onclick=()=>{
      if(openedRow!==box)return openTrash(box)
      closeTrash()
      cities=cities.filter(v=>key(v)!==key(c))
      volatile.delete(key(c));retries.delete(key(c));errors.delete(key(c))
      try{localStorage.removeItem(key(c))}catch{}
      if(city&&key(city)===key(c))city=cities[0]
      save()
      $('#return').hidden=!city
      drawSaved()
    }
    box.append(b)
    bindCity(box,c)
  }
  return box
}
function drawSaved(){
  if(gesture||openedRow){redrawPending=true;return}
  redrawPending=false
  $('#privacy').hidden=!!cities.length
  $('#reorder').className=sortMode==='manual'?'':'sorted'
  $('#sort').value=sortMode
  const now=Date.now()
  const entries=cities.map(c=>({
    c,name:labelFor(c),country:countryFor(c),
    clock:sortMode==='timezone'?cityClock(c.zone||read(key(c))?.zone,now):null
  }))
  const list=orderedCities(entries,sortMode,lang)
  $('#saved').replaceChildren(...list.map(({c,clock})=>row(c,true,clock)))
  if(!cities.length)$('#saved').textContent=L.choose
  cities.forEach(c=>updateView(key(c)))
}
function changeOrder(mode){
  closeTrash()
  sortMode=mode
  store('cityOrder',mode)
  drawSaved()
}
$('#sort').onchange=()=>changeOrder($('#sort').value)
document.onpointerdown=e=>{
  if(openedRow&&!openedRow.contains(e.target))closeTrash()
}
window.onblur=()=>finishGesture(true)
function places(){
  $('#home').hidden=true;$('#places').hidden=false;$('#return').hidden=!city
  if(sortMode!=='timezone')drawSaved()
  refresh()
  cities.forEach(localize)
  window.scrollTo(0,0)
}
function back(){
  if(gesture)finishGesture(true)
  else if(openedRow)closeTrash()
  else if(!$('#places').hidden&&city)select(city)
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
    const language=lang, results=[]
    function append(rows){
      if(token!==searchToken)return
      for(const v of rows||[]){
        if(!validCity({name:v.name,lat:v.latitude,lon:v.longitude})||results.some(c=>v.id&&v.id===c.geoId||distance(c,v)<.5))continue
        results.push({lat:v.latitude,lon:v.longitude,name:v.name,geoId:v.id,zone:v.timezone,labels:{[language]:cityLabel(v)}})
      }
      if(results.length)r.replaceChildren(...results.map(c=>row(c)))
    }
    const data=await ask('search',q).catch(()=>null)
    if(token!==searchToken)return
    append(data?.results)
    const script=[[/[Ա-֏]/,'hy'],[/[ა-ჰ]/,'ka'],[/[ぁ-ヿ一-鿿]/,'ja'],[/[가-힣]/,'ko'],[/[א-ת]/,'he'],[/[؀-ۿ]/,'ar'],[/[ก-๛]/,'th'],[/[Α-ω]/,'el'],[/[А-яЁё]/,'ru']].find(([re])=>re.test(q))?.[1]
    if(script&&script!==language){
      const native=await ask('search',q,{},script).catch(()=>null)
      if(token!==searchToken)return
      const ids=(native?.results||[]).filter(v=>v.id&&!results.some(c=>c.geoId===v.id)).slice(0,4)
      await Promise.all(ids.map(async v=>{
        const translated=await ask('city',String(v.id),{},language).catch(()=>null)
        if(translated)append([translated])
      }))
    }
    if(token!==searchToken)return
    if(!results.length){
      const extra=await ask('native',q,{},language).catch(()=>null)
      if(token!==searchToken)return
      append(extra?.results)
      if(!data&&!extra&&!results.length)throw Error()
    }
    if(token!==searchToken)return
    if(!results.length)r.replaceChildren()
    if(!r.children.length)r.textContent=L.missing
  }catch{if(token===searchToken)r.textContent=L.offline}
}
async function locate(byIp=false){
  const token=++locationToken,hint=$('#hint')
  hint.textContent=L.locating
  let c
  if(!byIp){
    try{c=await ask('locate');c.source='device';if(!c.name)c.name=L.here}catch{}
  }else{
    hint.textContent=L.ipLookup
    try{
      const p=await ask('ip')
      if(p.success&&p.city)c={lat:p.latitude,lon:p.longitude,name:p.city,source:'ip',country:p.country}
    }catch{}
  }
  if(token!==locationToken)return
  if(validCity(c))select(c)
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
$('#locate').onclick=()=>locate()
$('#byIp').onclick=()=>locate(true)
if(city)select(city)
else places()
setInterval(()=>{if(!document.hidden)refresh()},60000)
