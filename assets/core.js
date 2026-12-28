'use strict'
const stops=[[-50,169,75,255],[-30,122,99,255],[-15,65,124,255],[0,65,209,255],
  [12,117,230,194],[22,255,212,106],[30,255,166,51],[50,255,99,10]]
function thermal(t){
  const i=Math.max(1,stops.findIndex(s=>s[0]>=Math.min(50,t)))
  const a=stops[i-1],b=stops[i],p=Math.min(1,Math.max(0,(t-a[0])/(b[0]-a[0])))
  return 'rgb('+a.slice(1).map((v,j)=>Math.round(v+(b[j+1]-v)*p)).join(',')+')'
}
const models=['gfs_seamless','ecmwf_ifs025','icon_seamless']
const valid=Number.isFinite
function median(values){
  const a=values.filter(valid).sort((a,b)=>a-b), n=a.length
  return n ? (a[Math.floor(n/2)]+a[Math.floor((n-1)/2)])/2 : null
}
function direction(values){
  const a=values.filter(valid).map(v=>v*Math.PI/180)
  const sum=f=>a.reduce((s,x)=>s+f(x),0)
  const x=sum(Math.cos), y=sum(Math.sin)
  return Math.hypot(x,y)<0.01?null:(Math.atan2(y,x)*180/Math.PI+360)%360
}
function parse(data){
  const h=data.hourly
  const hours=h.time.map((time,i)=>{
    const values=k=>models.map(m=>h[k+'_'+m]?.[i]??null)
    const mid=k=>median(values(k))
    const temps=values('temperature_2m'), t=median(temps)
    const codes=values('weather_code')
    const best=temps.map((v,i)=>({i,d:valid(v)?Math.abs(v-t):Infinity}))
      .filter(o=>valid(codes[o.i])).sort((a,b)=>a.d-b.d)[0]
    const code=codes.find(c=>valid(c)&&codes.filter(x=>x===c).length>=2)??codes[best?.i]??null
    const probability=median(values('precipitation_probability').filter(p=>p>=0&&p<=100))
    return {time,t,temps,code,codes,probability,day:mid('is_day')!==0,feel:mid('apparent_temperature'),
      humidity:mid('relative_humidity_2m'),wind:mid('wind_speed_10m'),
      dir:direction(values('wind_direction_10m'))}
  }).filter(h=>valid(h.t))
  if(!hours.length)throw Error('Missing temperature')
  return {hours,zone:data.timezone,elevation:data.elevation}
}
function localTime(zone,ms){
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',
    day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(ms)
  const v=Object.fromEntries(parts.map(p=>[p.type,p.value]))
  return v.year+'-'+v.month+'-'+v.day+'T'+v.hour+':'+v.minute
}
function cityClock(zone,now){
  if(!zone)return null
  try{
    const local=localTime(zone,now)
    const offset=Math.round((Date.parse(local+'Z')-Math.floor(now/60000)*60000)/60000)
    const minutes=Math.abs(offset)
    const suffix=minutes%60?':'+String(minutes%60).padStart(2,'0'):''
    return {offset,text:local.slice(11)+' · UTC'+(offset<0?'−':'+')+Math.floor(minutes/60)+suffix}
  }catch{return null}
}
function orderedCities(entries,mode,language){
  if(mode==='manual')return entries.slice()
  const {compare}=new Intl.Collator(language,{sensitivity:'base',numeric:true})
  return entries.slice().sort((a,b)=>{
    if(mode==='timezone'){
      const diff=(b.clock?.offset??-Infinity)-(a.clock?.offset??-Infinity)
      if(diff)return diff
    }
    if(mode==='byCountry'){
      if(Boolean(a.country)!==Boolean(b.country))return a.country?-1:1
      const diff=compare(a.country||'',b.country||'')
      if(diff)return diff
    }
    return compare(a.name,b.name)
  })
}
// Approximate geometric altitude from the Sun's ecliptic longitude and sidereal time.
function solarHeight({lat,lon},ms){
  const rad=Math.PI/180
  const days=ms/86400000-10957.5
  const anomaly=(357.529+0.98560028*days)*rad
  const lambda=(280.459+0.98564736*days+1.915*Math.sin(anomaly)+0.020*Math.sin(2*anomaly))*rad
  const tilt=(23.439-0.00000036*days)*rad
  const ra=Math.atan2(Math.cos(tilt)*Math.sin(lambda),Math.cos(lambda))
  const dec=Math.asin(Math.sin(tilt)*Math.sin(lambda))
  const angle=(280.46061837+360.98564736629*days+lon)*rad-ra
  const sinH=Math.sin(lat*rad)*Math.sin(dec)+Math.cos(lat*rad)*Math.cos(dec)*Math.cos(angle)
  return Math.asin(Math.max(-1,Math.min(1,sinH)))/rad
}
// Fractions of a half-turn. The lower extensions each span 30 degrees.
const midnightLeft=-1/6,midnightRight=1+1/6
function solarScale(start,rise,set,end){
  const anchors=[[start,midnightLeft]]
  if(rise!==null&&set!==null&&set<rise){
    anchors.push([set,0],[rise,1])
  }else{
    if(rise!==null)anchors.push([rise,0])
    if(set!==null)anchors.push([set,1])
  }
  anchors.push([end,midnightRight])
  return time=>{
    if(time<=start)return midnightLeft
    for(let i=1;i<anchors.length;i++){
      const [a,lo]=anchors[i-1],[b,hi]=anchors[i]
      if(time===b)return hi
      if(time<b)return lo+(hi-lo)*(time-a)/(b-a)
    }
    return midnightRight
  }
}
function solarDay(city,zone,now){
  const date=localTime(zone,now).slice(0,10)
  // Resolve both midnights independently, including 23/25-hour days.
  function midnight(offset){
    const target=Date.parse(date+'T00:00Z')+offset*86400000
    let t=target
    for(let i=0;i<3;i++)t+=target-Date.parse(localTime(zone,t)+'Z')
    return t
  }
  const start=midnight(0),end=midnight(1)
  const horizon=-0.833
  const ranges=[],blueRanges=[]
  let rise=null,set=null,previous=solarHeight(city,start)
  const startsInDay=previous>=horizon
  let gold=startsInDay&&previous<6?start:null
  let blue=previous>=-6&&!startsInDay?start:null
  const step=300000
  for(let t=start+step;t<=end;t+=step){
    const height=solarHeight(city,t)
    for(const level of [-6,horizon,6]){
      if((previous<level)===(height<level))continue
      const up=height>previous
      const at=t-step+step*(level-previous)/(height-previous)
      if(level===-6||level===horizon){
        if(up===(level===-6))blue=at
        else if(blue!==null){blueRanges.push([blue,at]);blue=null}
        if(level===-6)continue
      }
      if(level===horizon){
        if(up)rise=at
        else set=at
      }
      if(up===(level===horizon))gold=at
      else if(gold!==null){ranges.push([gold,at]);gold=null}
    }
    previous=height
  }
  if(gold!==null)ranges.push([gold,end])
  if(blue!==null)blueRanges.push([blue,end])
  const polar=rise===null&&set===null?(previous<horizon?'polarNight':'polarDay'):null
  const project=solarScale(start,rise,set,end)
  const position=project(now)
  const altitude=solarHeight(city,now)
  const fraction=altitude>=horizon?position:null
  const clock=ms=>ms===null?'—':localTime(zone,ms+30000).slice(11)
  const heights=Array.from({length:41},(_,i)=>solarHeight(city,start+(end-start)*i/40))
  const toBand=([a,b])=>({start:project(a),end:project(b),since:clock(a),until:clock(b)})
  const bands=ranges.map(toBand)
  const blueBands=blueRanges.map(toBand)
  const daylight=[]
  if(startsInDay)daylight.push([midnightLeft,set===null?midnightRight:project(set)])
  if(rise!==null)daylight.push([project(rise),set>rise?project(set):midnightRight])
  return {rise:clock(rise),set:clock(set),reversed:set!==null&&rise!==null&&set<rise,
    daylight,polar,fraction,heights,bands,blueBands,position,altitude}
}
function station(list,city,now,elevation,t){
  const rad=Math.PI/180
  return list.filter(s=>s.icaoId&&[s.lat,s.lon,s.temp,s.obsTime].every(valid)).map(s=>{
    const a=Math.sin((s.lat-city.lat)*rad/2)**2+Math.cos(city.lat*rad)*Math.cos(s.lat*rad)*Math.sin((s.lon-city.lon)*rad/2)**2
    const km=12742*Math.asin(Math.sqrt(a)), age=(now-s.obsTime*1000)/60000
    return {...s,km,age,score:km+age*.25}
  }).filter(s=>s.km<=40&&s.age>=0&&s.age<=90&&Math.abs(s.temp-t)<=6&&
    (!valid(elevation)||!valid(s.elev)||Math.abs(s.elev-elevation)<=200))
    .sort((a,b)=>a.score-b.score)[0]
}
const forecastDays=5
function dialDegrees(t){
  const n=Math.min(50,Math.abs(t))
  return Math.sign(t)*(n<=30?n*3:90+(n-30)*1.5)
}
function forecastScale(days){
  const low=Math.max(-50,Math.floor(Math.min(-30,...days.map(d=>d.min))/5)*5)
  const high=Math.min(50,Math.ceil(Math.max(30,...days.map(d=>d.max))/5)*5)
  const percent=t=>Math.max(0,Math.min(100,100*(t-low)/(high-low)))
  const points=[low,...stops.map(s=>s[0]).filter(t=>t>low&&t<high),high]
  const gradient=points.map(t=>thermal(t)+' '+percent(t)+'%').join(',')
  return {low,high,percent,gradient}
}
function priority(code){
  if(code>=95)return 4
  if([56,57,66,67].includes(code))return 3
  if([75,86,82,65].includes(code))return 2
  return 0
}
function daytime(hours){
  const windowHours=hours.filter(h=>{
    const hour=Number(h.time.slice(11,13))
    return hour>=7&&hour<=19
  })
  // Open-Meteo timestamps precipitation at the end of the preceding hour.
  const chances=windowHours.filter(h=>h.time.slice(11,13)!=='07').map(h=>h.probability).filter(valid)
  const probability=chances.length?Math.max(...chances):null
  const groups=new Map()
  for(const h of windowHours){
    const c=h.code
    if(!valid(c))continue
    // Pool different intensities of the same precipitation type.
    const rank=priority(c)
    const kind=rank?c:c>=85||(c>=70&&c<80)?'snow':c>=60?'rain':c>=50?'drizzle':c
    const group=groups.get(kind)||{rank,score:0,peak:0,h}
    const p=(h.time.slice(11,13)==='07'?50:(h.probability??50))/100
    if(c>=50){
      group.score+=p
      if(p>group.peak)group.h=h
      group.peak=Math.max(group.peak,p)
    }else group.score++
    groups.set(kind,group)
  }
  // A likely short shower or several wet hours outweigh fair intervals.
  const events=[...groups.values()].filter(g=>g.rank||g.h.code>=50&&(g.peak>=.6||g.score>=1))
  const candidates=events.length?events:[...groups.values()]
  candidates.sort((a,b)=>b.rank-a.rank||b.score-a.score||b.peak-a.peak||b.h.code-a.h.code)
  const code=candidates[0]?.h.code??null
  const day=windowHours.some(h=>h.day)
  return {code,day,probability}
}
const refreshInterval=15*60000
function updateState(at,now,busy,failed){
  if(busy)return 'updating'
  if(failed)return 'updateFailed'
  if(!valid(at))return 'waiting'
  return now-at>=refreshInterval?'cached':'fresh'
}
function summary(data,city,now){
  const local=localTime(data.zone,now), key=local.slice(0,10)
  const days=[]
  for(let i=0;i<=forecastDays;i++){
    const date=new Date(Date.parse(key+'T12:00Z')+i*86400000).toISOString().slice(0,10)
    const hours=data.hours.filter(h=>h.time.startsWith(date))
    if(!hours.length)continue
    const ts=hours.map(h=>h.t)
    const rep=daytime(hours)
    days.push({date,tomorrow:i===1,hours,min:Math.min(...ts),max:Math.max(...ts),rep})
  }
  if(days[0]?.date!==key)return null
  const today=days.shift()
  const index=today.hours.findIndex(h=>h.time.slice(0,13)===local.slice(0,13))
  if(index<0)return null
  const h={...today.hours[index],day:solarHeight(city,now)>=-0.833}
  today.hours[index]=h
  const obs=station(data.stations||[],city,now,data.elevation,h.t)
  const weight=obs ? .65*(1-obs.km/50)*(1-obs.age/110):0
  const t=h.t+(obs?(obs.temp-h.t)*weight:0)
  today.min=Math.min(today.min,t)
  today.max=Math.max(today.max,t)
  return {today,days,h,t,obs,local}
}
if(typeof module!=='undefined')module.exports={thermal,parse,median,direction,summary,station,localTime,updateState,daytime,dialDegrees,forecastScale,solarDay,solarHeight,solarScale,cityClock,orderedCities}
