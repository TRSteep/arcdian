const test=require('node:test'),assert=require('node:assert/strict')
const {parse,summary,direction,station,median,localTime}=require('../assets/core')
const now=Date.parse('2026-12-26T21:05Z'), city={lat:55.75,lon:37.62}
const obs={...city,icaoId:'TEST',temp:3,obsTime:now/1000,elev:120}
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
if(require('fs').existsSync('.cache/forecast.json'))test('older four-day Moscow fixture still works',()=>{
  const data=parse(require('../.cache/forecast.json'))
  data.stations=require('../.cache/stations.json')
  const s=summary(data,city,Date.parse(data.hours[0].time+'Z')+18.5*3600000)
  assert.ok(s.obs)
  assert.equal(s.today.hours.length,24)
  assert.equal(s.days.length,3)
  console.log(s.h.temps,s.obs?.icaoId,s.t)
})
test('cold highs remain blue, hot days are red',()=>{
  const {thermal}=require('../assets/core')
  assert.equal(thermal(-6),'rgb(65,175,255)')
  assert.equal(thermal(35),'rgb(255,110,78)')
})
test('all languages have complete translations',()=>{
  const locales=require('../assets/locales')
  for(const labels of Object.values(locales)){
    assert.deepEqual(Object.keys(labels).sort(),Object.keys(locales.en).sort())
    assert.ok(Object.values(labels).every(v=>v.trim()))
    assert.equal(labels.compass.split(' ').length,8)
  }
})
