// One scoring implementation for the browser and the authoritative rescore.
import {matches} from './match.js'
export const MAX=30000
export function step(q,elapsed,event){
 const cap=Math.min(MAX-elapsed,q.seconds*1000)
 const used=Math.max(0,Math.min(cap,Math.round(Number(event.used)||0)))
 const ok=used<cap&&event.action==='answer'&&matches(q,String(event.word||'').slice(0,100))
 const pass=!ok&&event.action==='pass'&&used<cap
 const cost=ok?used:pass?Math.min(MAX-elapsed,used+2000):cap
 return {ok,pass,used,cost,elapsed:elapsed+cost}
}
export function evaluate(cards,events){
 let elapsed=0,correct=0
 const rows=[]
 for(const [n,ev] of events.entries()){
  if(!cards[n]||elapsed>=MAX)throw Error('Invalid run length')
  const r=step(cards[n],elapsed,ev)
  if(r.ok)correct++
  elapsed=r.elapsed
  rows.push({...r,at:Math.max(0,Math.min(600000,Math.round(Number(ev.at)||0)))})
 }
 if(elapsed<MAX&&events.length!==cards.length)throw Error('Incomplete run')
 return {score:Math.round(elapsed/100)*100,correct,rows}
}
export function compare(a,b){return Math.sign(a.correct-b.correct||b.score-a.score)}
