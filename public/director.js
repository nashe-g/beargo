import {openMic,recognize} from './speech.js'
import {clean,judge} from './match.js'
const $=s=>document.querySelector(s)
export function balance(g){
 const notes=[],seen=new Map()
 g.cards.forEach((q,j)=>{
  const name='Clue '+(j+1)
  if(!q.prompt&&!q.asset)notes.push(name+' needs media or a prompt.')
  if(!q.answers.length)notes.push(name+' needs an answer.')
  if(q.clip>q.seconds)notes.push(name+' has a clip longer than its clock.')
  if(q.answers.length>30||q.answers.some(a=>a.length>80))notes.push(name+' exceeds 30 aliases or 80 characters per answer.')
  for(const word of q.answers){
   const a=clean(word)
   if(!a||['pass','skip'].includes(a))notes.push(name+' needs a speakable answer without reserved commands.')
   else if(seen.has(a))notes.push(name+' repeats “'+word+'” from clue '+seen.get(a)+'.')
   else{
    if(a.length===1||['a','the','it','yes','no'].includes(a))notes.push(name+' has a short or ambiguous alias “'+word+'”.')
    if([...seen].some(([other,k])=>k!==j+1&&(' '+a+' ').includes(' '+other+' ')))notes.push(name+' contains an earlier answer. Check the aliases.')
    seen.set(a,j+1)
   }
  }
 })
 const box=$('#checks')
 if(!box)return
 if(!notes.length){box.hidden=true;box.replaceChildren();return}
 box.hidden=false
 const title=document.createElement('summary')
 title.textContent=notes.length+' editorial notes'
 box.replaceChildren(title)
 for(const note of new Set(notes)){
  const p=document.createElement('p');p.textContent=note;box.append(p)
 }
}
let session
export function stopTest(){
 session?.abort();session=null
}
addEventListener('pagehide',stopTest)
export function voice(q){
 const btn=$('#tryMic'),line=$('#transcript')
 const check=(t,ms)=>{
  const result=judge(q,t)
  line.textContent=(result.action==='answer'?'Accepted · ':'')+result.method+' · “'+(t||'…')+'”'+(ms==null?'':' · '+ms+' ms')
 }
 $('#tryWords').oninput=ev=>check(ev.target.value)
 btn.onclick=async()=>{
  if(session){stopTest();line.textContent='';return}
  const controller=session=new AbortController()
  let mic,timer
  const finish=()=>{if(session===controller)stopTest()}
  controller.signal.onabort=()=>{clearTimeout(timer);mic?.close();btn.textContent='Test mic'}
  btn.textContent='Stop';line.textContent='Opening microphone…'
  try{
   mic=await openMic({signal:controller.signal})
   if(controller.signal.aborted){mic.close();return}
   line.textContent='Listening… Say one answer.'
   timer=setTimeout(()=>{finish();line.textContent='No speech detected. Try again.'},12000)
   mic.listen(async({clip})=>{
    clearTimeout(timer);mic.close();line.textContent='Checking…'
    try{
     const data=await recognize(clip,'studio','',controller.signal)
     if(!controller.signal.aborted)check(data.text,data.ms)
    }catch(err){if(!controller.signal.aborted)line.textContent=err.message}
    finally{finish()}
   })
  }catch(err){if(!controller.signal.aborted){finish();line.textContent=err.message}}
 }
}
const percent=(n,d)=>Number(d)?Math.round(n*100/d)+'%':'—'
export async function report(out,game,request,e){
 out.textContent='Loading results…'
 const data=await request('insights',{id:game.id})
 const {starts,finishes,avg,links,invites,converted,eligible,watched,clues}=data
 const stats=[
  ['Plays',starts,finishes+' finished'],
  ['Completion',percent(finishes,starts),'Finished runs / starts'],
  ['Average time',avg==null?'—':(avg/1000).toFixed(1)+'s','Includes pass penalties'],
  ['Links enabled',percent(links,finishes),(links||0)+' public results / '+finishes],
  ['Invite conversion',percent(converted,invites),converted+' finished / '+invites+' new guests'],
  ['Replay starts',percent(watched,eligible),watched+' watched / '+eligible+' offered']
 ]
 out.innerHTML='<div class="metrics">'+stats.map(([k,v,d])=>'<article><small>'+k+'</small><strong>'+v+'</strong><small>'+d+'</small></article>').join('')+'</div>'+
 '<article class="detail"><div class="row"><h2>Clue breakdown</h2><button id="sort">Most passes ↓</button></div><div class="scroll"><table><thead><tr><th>Answer</th><th>Reached</th><th>Correct</th><th>Passes</th><th>Timeouts</th><th>Avg. think time</th></tr></thead><tbody></tbody></table></div></article>'+
 '<p>Beat My Time only · One guest per browser and edition. Links enabled counts currently shared runs. Invite conversion counts fresh visitors who finished after opening a live invitation. Replay starts count guests who began watching after seeing an invitation with a replay. Tracking begins with this Studio update.</p>'
 let sort=false
 function draw(){
  const rows=game.cards.map((q,j)=>({j,title:q.answers[0],...clues[j]}))
  if(sort)rows.sort((a,b)=>(b.passes||0)-(a.passes||0))
  out.querySelector('tbody').innerHTML=rows.map(({j,title,seen,hits,passes,ms})=>'<tr><th>'+(j+1)+'. '+e(title)+'</th><td>'+(seen||0)+'</td><td><meter min="0" max="'+(Number(seen)||1)+'" value="'+(hits||0)+'"></meter> '+percent(hits,seen)+'</td><td>'+(passes||0)+'</td><td>'+(seen?seen-hits-passes:0)+'</td><td>'+(seen?(ms/1000).toFixed(1)+'s':'—')+'</td></tr>').join('')
 }
 draw();out.querySelector('#sort').onclick=ev=>{sort=!sort;ev.target.textContent=sort?'Clue order':'Most passes ↓';draw()}
}
