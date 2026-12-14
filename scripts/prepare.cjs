const fs=require('node:fs'),assert=require('node:assert/strict');
const dates=require('../original/captured-days.json')
const holidays={}
for(let y=2020;y<=2027;y++) {
 const data=JSON.parse(fs.readFileSync('.build/'+y+'.json'))
 data.days.forEach(({date,name,isOffDay})=>{
   assert(/^\d{4}-\d{2}-\d{2}$/.test(date) && typeof isOffDay==='boolean'&&name)
   const key=date.slice(0,4); holidays[key]??=[]; if(!holidays[key].some(r=>r[0]===date.slice(5)))holidays[key].push([date.slice(5),name,+isOffDay])})
}
fs.writeFileSync('content/holidays.json',JSON.stringify(holidays))
const rows=new Map()
for(const line of fs.readFileSync('.build/archive.md','utf8').split('\n')){
 const m=line.trim().match(/^(\d{4})-(\d\d)-(\d\d) \| \[(.*)\]\((https:\/\/[^)]*)\)/)
 if(!m) continue
 const id=m[5].match(/id=OHR\.([a-zA-Z0-9_-]+?)_(UHD|1920x1080)\.jpg/)
 if(id) rows.set(m[1]+m[2]+m[3],[id[1],m[4].trim()])
}
let matches=0
for(const [date,id,title] of dates.slice(0,-1)){
 if(rows.get(date)?.[0]!==id) rows.set(date,[id,title])
 else matches++
}
const sorted=[...rows.entries()].sort(([a],[b])=>a.localeCompare(b)).map(([key,row])=>[key,...row])
fs.writeFileSync('content/archive.json',JSON.stringify(sorted))
fs.writeFileSync('.build/pics.txt',dates.slice(0,-1).map(([d,id])=>{assert(/^[\w-]+$/.test(id));return id}).join('\n')+'\n')
console.log({matches,total:sorted.length,example:sorted.at(-1)})
