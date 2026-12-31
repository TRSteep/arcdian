const test=require('node:test'),assert=require('node:assert/strict')
const {parse,summary,direction,station,median,localTime}=require('../assets/core')
const now=Date.parse('2026-12-26T21:05Z'), city={lat:55.75,lon:37.62}
const obs={...city,icaoId:'TEST',temp:3,obsTime:now/1000,elev:120}
const {daytime,dialDegrees,forecastScale}=require('../assets/core')
const {solarDay,solarScale}=require('../assets/core')
const {cityClock,orderedCities}=require('../assets/core')
test('New Year order includes date line, fractional offsets and unknown zones',()=>{
  const entries=['Pacific/Pago_Pago','Asia/Kathmandu','Pacific/Kiritimati','Europe/London','invalid'].map(name=>({name,clock:cityClock(name,now)}))
  assert.deepEqual(orderedCities(entries,'timezone','en').map(e=>e.clock?.offset),[840,345,0,-660,undefined])
  assert.equal(entries[1].clock.text,'02:50 · UTC+5:45')
  assert.equal(cityClock('Europe/London',Date.UTC(2026,6,1)).offset,60)
})
test('city and country use locale order without altering manual order',()=>{
  const entries=[{name:'Уфа',country:'Россия'},{name:'Ереван',country:'Армения'},{name:'Астрахань',country:'Россия'},{name:'Б',country:''}]
  const sorted=mode=>orderedCities(entries,mode,'ru').map(v=>v.name)
  assert.deepEqual(sorted('byCity'),['Астрахань','Б','Ереван','Уфа'])
  assert.deepEqual(sorted('byCountry'),['Ереван','Астрахань','Уфа','Б'])
  assert.deepEqual(sorted('manual'),['Уфа','Ереван','Астрахань','Б'])
})
test('each night extension occupies 30 degrees regardless of daylight duration',()=>{
  for(const [rise,set,end] of [[4,22,24],[10,16,24],[6,18,23],[7,19,25]]){
    const scale=solarScale(0,rise,set,end)
    const points=[0,rise/2,rise,(rise+set)/2,set,(set+end)/2,end]
    assert.deepEqual(points.map(t=>Math.round(180*scale(t))),[-30,-15,0,90,180,195,210])
  }
})
test('Ufa marker resets at local midnight, not UTC midnight',()=>{
  const get=ms=>solarDay({lat:54.74,lon:55.97},'Asia/Yekaterinburg',ms)
  const midnight=Date.parse('2026-12-28T19:00Z')
  assert.ok(get(midnight-1000).position>1.166)
  assert.equal(get(midnight).position,-1/6)
  assert.equal(get(midnight).bands[0].until,'10:52')
  assert.equal(get(midnight).bands[1].since,'15:44')
})
test('London solar arc, photography windows and night',()=>{
  const sun=hour=>solarDay({lat:51.51,lon:-.13},'Europe/London',Date.UTC(2026,11,28,hour))
  const noon=sun(12)
  assert.equal(noon.rise,'08:06')
  assert.equal(noon.set,'15:58')
  assert.ok(Math.abs(noon.fraction-.5)<.01)
  assert.deepEqual(noon.bands.map(b=>[b.since,b.until]),[['08:06','09:07'],['14:57','15:58']])
  assert.equal(noon.bands[0].start,0)
  assert.equal(noon.bands[1].end,1)
  assert.ok(sun(9).fraction<noon.bands[0].end)
  assert.ok(sun(10).fraction>noon.bands[0].end)
  assert.ok(sun(15).fraction>noon.bands[1].start)
  assert.equal(sun(7).fraction,null)
  assert.equal(sun(16).fraction,null)
  assert.ok(sun(7).position<0)
  assert.ok(sun(16).position>1)
  assert.equal(noon.position,noon.fraction)
  assert.ok(sun(16).altitude<0)
})
test('blue hour follows the solar altitude on both sides of daylight',()=>{
  const at=hour=>solarDay({lat:54.74,lon:55.97},'Asia/Yekaterinburg',Date.UTC(2026,11,28,hour))
  const [morning,evening]=at(7).blueBands
  assert.deepEqual([morning.since,morning.until,evening.since,evening.until],['08:55',at(7).rise,at(7).set,'17:41'])
  assert.equal(morning.end,0)
  assert.equal(evening.start,1)
  assert.ok(morning.start<at(4).position&&at(4).position<morning.end)
  assert.ok(evening.start<at(12).position&&at(12).position<evening.end)
})
test('blue and gold share exact boundaries without overlap across seasons',()=>{
  const locations=[[54.74,55.97,'Asia/Yekaterinburg'],[51.51,-.13,'Europe/London'],
    [36.54,32,'Europe/Istanbul'],[-33.87,151.21,'Australia/Sydney']]
  for(const [lat,lon,zone] of locations){
    for(let month=0;month<12;month++){
      const day=solarDay({lat,lon},zone,Date.UTC(2026,month,15,10))
      const [am,pm]=day.blueBands
      assert.equal(am.end,day.bands[0].start)
      assert.equal(pm.start,day.bands.at(-1).end)
      assert.equal(am.until,day.rise)
      assert.equal(pm.since,day.set)
      assert.ok(am.start<am.end&&pm.start<pm.end)
      for(const blue of day.blueBands)for(const gold of day.bands)
        assert.ok(blue.end<=gold.start||gold.end<=blue.start)
    }
  }
})
test('polar day and night do not show midnight as sunrise',()=>{
  const sun=month=>solarDay({lat:69.65,lon:18.96},'Europe/Oslo',Date.UTC(2026,month,21,12))
  assert.equal(sun(5).polar,'polarDay')
  assert.equal(sun(5).rise,'—')
  assert.deepEqual(sun(5).blueBands,[])
  assert.equal(sun(11).polar,'polarNight')
  assert.equal(sun(11).fraction,null)
  assert.ok(Number.isFinite(sun(11).position))
  assert.deepEqual(sun(11).bands,[])
  assert.equal(sun(11).blueBands.length,1)
})
test('low winter sun can remain golden for the entire daylight arc',()=>{
  const day=solarDay({lat:65,lon:25},'Europe/Helsinki',Date.UTC(2026,11,21,10))
  assert.equal(day.bands.length,1)
  assert.equal(day.bands[0].start,0)
  assert.equal(day.bands[0].end,1)
  assert.deepEqual([day.bands[0].since,day.bands[0].until],[day.rise,day.set])
})
test('solar times use local date and summer clock on DST transition',()=>{
  const day=solarDay({lat:51.51,lon:-.13},'Europe/London',Date.UTC(2026,2,29,12))
  assert.match(day.rise,/^06:/)
  assert.match(day.set,/^19:/)
})
const hour=(n,code,probability)=>({time:'2026-12-28T'+String(n).padStart(2,'0')+':00',code,day:true,probability})
test('main arc spans ±30 above the horizon and ±50 on the extensions',()=>{
  assert.deepEqual([-55,-50,-40,-30,0,15,30,40,50,55].map(dialDegrees),[-120,-120,-105,-90,0,45,90,105,120,120])
})
test('forecast shares one scale, expanding only on the required sides',()=>{
  for(const [min,max,left,right] of [[-19,23,-30,30],[-31,26,-35,30],[-4,44,-30,45],[-56,59,-50,50]]){
    const {low,high,percent}=forecastScale([{min,max:0},{min:0,max}])
    assert.deepEqual([low,high],[left,right])
    assert.equal(percent(0),-100*left/(right-left))
    assert.equal(percent(-60),0)
    assert.equal(percent(60),100)
  }
})
test('include both 07 and 19, ignore overnight storms and missing probabilities',()=>{
  const s=daytime([hour(6,99,100),hour(7,0,10),hour(19,61,75),hour(20,95,98)])
  assert.equal(s.code,61)
  assert.equal(s.probability,75)
  assert.equal(daytime([hour(12,3,null)]).probability,null)
  assert.equal(daytime([hour(12,3,0)]).probability,0)
  assert.equal(daytime([hour(7,3,90),hour(8,3,5),hour(19,3,0)]).probability,5)
})
test('duration, probability and significant events change the daytime icon',()=>{
  const dry=Array.from({length:7},(_,i)=>hour(10+i,0,0))
  const wet=[hour(7,61,40),hour(8,63,40),hour(9,61,40)]
  assert.equal(daytime([...dry,wet[0]]).code,0)
  assert.equal(daytime([...dry,...wet]).code,61)
  assert.equal(daytime([...dry,hour(18,71,85)]).code,71)
  for(const code of [95,66,75,82]){
    assert.equal(daytime([...dry,...wet,hour(18,code,30)]).code,code)
  }
})
test('hourly probability uses median of available models',()=>{
  const {hours}=parse({timezone:'UTC',hourly:{time:['2026-12-28T08:00'],temperature_2m_gfs_seamless:[5],
    precipitation_probability_gfs_seamless:[80],precipitation_probability_icon_seamless:[25],
    precipitation_probability_ecmwf_ifs025:[70]}})
  assert.equal(hours[0].probability,70)
})
test('retain individual weather codes even when the temperature is below freezing',()=>{
  const data=parse({timezone:'UTC',hourly:{
    time:['2026-12-27T17:00'],temperature_2m_icon_seamless:[-7],
    weather_code_gfs_seamless:[51],weather_code_ecmwf_ifs025:[71],weather_code_icon_seamless:[51]
  }})
  assert.deepEqual(data.hours[0].codes,[51,71,51])
  assert.equal(data.hours[0].code,51)
})
test('median ignores gaps and extreme model',()=>{
  assert.equal(median([1,2,40]),2)
  assert.equal(median([null,2,4]),3)
  assert.equal(median([null]),null)
})
test('north wrap and opposing winds',()=>{
  assert.equal(direction([350,10]),0)
  assert.equal(direction([90,270]),null)
})
test('station proximity, age, elevation and outliers',()=>{
  const rows=[{...obs,lat:56.5},{...obs,obsTime:now/1000-5500},{...obs,elev:500},{...obs,temp:-12}]
  assert.equal(station(rows,city,now,120,1),undefined)
  assert.equal(station([...rows,obs],city,now,120,1).icaoId,'TEST')
})
test('city midnight, correction and expired cache',()=>{
  assert.equal(localTime('Europe/Moscow',now),'2026-12-27T00:05')
  const data=parse({timezone:'Europe/Moscow',hourly:{time:['2026-12-27T00:00'],temperature_2m_icon_seamless:[1]}})
  data.stations=[obs]
  const s=summary(data,city,now)
  assert.equal(s.t,2.3)
  assert.equal(s.today.max,s.t)
  assert.equal(summary(data,city,now+86400000),null)
})
test('five complete local days after today across New Year',()=>{
  const hours=Array.from({length:144},(_,i)=>({
    time:new Date(Date.UTC(2026,11,29,i)).toISOString().slice(0,16),t:i%24-10
  }))
  const s=summary({hours,zone:'Europe/Moscow'},city,Date.parse('2026-12-28T21:15Z'))
  assert.equal(s.days.length,5)
  assert.equal(s.days[0].date,'2026-12-30')
  assert.equal(s.days[4].date,'2027-01-03')
  for(const day of s.days)assert.deepEqual([day.min,day.max],[-10,13])
})
test('fresh, queued, in progress, cached and failed city updates',()=>{
  const {updateState}=require('../assets/core')
  assert.equal(updateState(now,now,false,false),'fresh')
  assert.equal(updateState(undefined,now,false,false),'waiting')
  assert.equal(updateState(now,now,true,false),'updating')
  assert.equal(updateState(now-900000,now,false,false),'cached')
  assert.equal(updateState(now,now,false,true),'updateFailed')
})
function sample(start,count,timezone='UTC',temperature=1){
  const time=Array.from({length:count},(_,i)=>Date.parse(start)/1000+i*3600)
  const data=parse({timezone,hourly:{time,temperature_2m_gfs_seamless:time.map(()=>temperature),
    weather_code_gfs_seamless:time.map(()=>0),precipitation_probability_gfs_seamless:time.map(()=>0)}})
  return {...data,at:time[0]*1000}
}
test('four-day Moscow forecast and nearby observation',()=>{
  const data=sample('2026-12-26T21:00Z',96,'Europe/Moscow')
  const s=summary({...data,stations:[obs]},city,now)
  assert.ok(s.obs)
  assert.equal(s.today.hours.length,24)
  assert.equal(s.days.length,3)
})
test('partial updates preserve old hours and clear stale marks after recovery',()=>{
  const {mergeForecast}=require('../assets/core')
  const start='2026-12-28T00:00Z'
  const full=sample(start,144),short=sample(start,24,'UTC',5)
  const mixed=mergeForecast(full,short)
  assert.equal(mixed.hours.length,144)
  const s=summary(mixed,city,full.at)
  assert.equal(s.t,5)
  assert.ok(s.days.every(d=>d.complete&&d.mixed))
  assert.ok(summary(mergeForecast(mixed,full),city,full.at).days.every(d=>!d.mixed))
  full.hours=full.hours.filter((_,i)=>i%24===0)
  assert.ok(summary(full,city,full.at).days.every(d=>d.partial&&!d.complete))
})
test('London repeated 01:00 and 23/25 hour days',()=>{
  const data=sample('2026-10-24T23:00Z',25,'Europe/London')
  data.hours[1].t=5
  data.hours[2].t=8
  for(const legacy of [false,true]){
    if(legacy)data.hours.forEach(h=>delete h.epoch)
    for(const [offset,t] of [[1.5,5],[2.5,8]]){
      const s=summary(data,city,data.at+offset*3600000)
      assert.equal(s.t,t)
      assert.ok(s.today.complete)
    }
  }
  const spring=sample('2026-03-29T00:00Z',23,'Europe/London')
  assert.ok(summary(spring,city,spring.at).today.complete)
})
test('snow majority wins independent of model order',()=>{
  for(const codes of [[0,71,73],[73,0,71],[71,73,0]]){
    const hourly={time:['2026-12-28T08:00']}
    ;['gfs_seamless','ecmwf_ifs025','icon_seamless'].forEach((m,i)=>{
      hourly['temperature_2m_'+m]=[-5]
      hourly['weather_code_'+m]=[codes[i]]
    })
    assert.equal(parse({timezone:'UTC',hourly}).hours[0].code,73)
  }
})
test('contradictory storm stays visible as a separate notice',()=>{
  const rep=daytime(Array.from({length:13},(_,i)=>hour(7+i,i===6?95:0,0)))
  assert.equal(rep.code,0)
  assert.deepEqual(rep.warnings,[{code:95,time:'13:00'}])
})
test('malformed data is rejected',()=>{
  const hourly={time:['2026-02-30T12:00'],temperature_2m_gfs_seamless:[1]}
  assert.throws(()=>parse({timezone:'UTC',hourly}))
  hourly.time=['2026-12-28T08:00']
  assert.throws(()=>parse({timezone:'bad zone',hourly}))
  hourly.weather_code_gfs_seamless=[999]
  assert.throws(()=>parse({timezone:'UTC',hourly}))
})
test('temperature colours run from violet through blue to orange',()=>{
  const {thermal}=require('../assets/core')
  assert.equal(thermal(-6),'rgb(65,175,255)')
  assert.equal(thermal(-50),'rgb(169,75,255)')
  assert.equal(thermal(50),'rgb(255,99,10)')
})
test('all languages have complete translations',()=>{
  const locales=require('../assets/locales')
  for(const labels of Object.values(locales)){
    assert.deepEqual(Object.keys(labels).sort(),Object.keys(locales.en).sort())
    assert.ok(Object.values(labels).every(v=>v.trim()))
    assert.equal(labels.compass.split(' ').length,8)
  }
})

test('solar countdown switches at dawn and dusk and uses the next local day',()=>{
  const london={lat:51.51,lon:-.13}
  const at=(d,h,m=0)=>solarDay(london,'Europe/London',Date.UTC(2026,11,d,h,m))
  assert.deepEqual(at(28,7).countdown,{event:'untilRise',minutes:66})
  assert.deepEqual(at(28,12).countdown,{event:'untilSet',minutes:238})
  assert.equal(at(28,12,1).countdown.minutes,237)
  const [h,m]=at(29,0).rise.split(':').map(Number)
  assert.deepEqual(at(28,23,59).countdown,{event:'untilRise',minutes:1+h*60+m})
  assert.equal(at(28,23,59).countdown.minutes,at(29,0).countdown.minutes+1)
})
test('solar countdown uses elapsed time on the spring clock change and handles polar seasons',()=>{
  const london={lat:51.51,lon:-.13}
  const midnight=solarDay(london,'Europe/London',Date.UTC(2026,2,29,0))
  const [h,m]=midnight.rise.split(':').map(Number)
  assert.equal(midnight.countdown.minutes,(h-1)*60+m)
  for(const [month,event] of [[5,'untilSet'],[11,'untilRise']]){
    const sun=solarDay({lat:69.65,lon:18.96},'Europe/Oslo',Date.UTC(2026,month,21,12))
    assert.equal(sun.countdown.event,event)
    assert.ok(sun.countdown.minutes>1440)
  }
})
