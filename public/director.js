import {clean,matches} from './match.js'
const $=s=>document.querySelector(s)
export function balance(g){
 const notes=[],seen=new Map()
 let estimate=0
 g.cards.forEach((q,j)=>{
  const name='Clue '+(j+1)
  const pace={easy:1.6,medium:2.7,hard:4.3}[q.difficulty]||2.7
  estimate+=Math.min(q.seconds,pace)
  if(!q.prompt&&!q.asset)notes.push(name+' needs media or a prompt.')
  if(!q.answers.length)notes.push(name+' needs an answer.')
  if(q.difficulty==='hard'&&!j)notes.push('Try an easier opener to build momentum.')
  if(q.seconds<pace)notes.push(name+' may need a longer clock.')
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
 if(estimate>30)notes.unshift('Likely over 30s. Trim the sequence or ease a hard clue.')
 const box=$('#checks')
 const title=document.createElement('summary')
 title.textContent=notes.length?notes.length+' editorial notes':'Ready for rehearsal'
 box.replaceChildren(title)
 for(const note of new Set(notes)){
  const p=document.createElement('p');p.textContent=note;box.append(p)
 }
 $('#pace').textContent='~'+Math.round(estimate)+'s / 30s'
 $('#track').replaceChildren(...g.cards.map((q,j)=>{
  const el=document.createElement('button')
  el.style.flex=q.seconds;el.className=q.difficulty||'medium'
  el.title='Clue '+(j+1)+' · '+el.className+' · '+q.seconds+'s'
  el.setAttribute('aria-label',el.title)
  el.onclick=()=>document.querySelectorAll('[data-index]')[j].click()
  return el
 }))
}
let speech
export function stopTest(){
 if(speech){speech.onend=speech.onresult=speech.onerror=null;speech.abort();speech=null}
}
export function voice(q){
 const btn=$('#tryMic'),line=$('#transcript')
 const judge=t=>{
  line.textContent=(matches(q,t)?'Accepted':/^(pass|skip)$/.test(clean(t))?'Pass command':'Try again')+' · “'+t+'”'
 }
 $('#tryWords').oninput=ev=>judge(ev.target.value)
 btn.onclick=()=>{
  if(speech){stopTest();btn.textContent='Test mic';return}
  const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
  if(!Speech){line.textContent='Voice unavailable here. Type a transcript to test it.';return}
  speech=new Speech()
  speech.lang='en-US';speech.interimResults=true
  speech.onresult=ev=>judge(ev.results[0][0].transcript)
  speech.onerror=()=>line.textContent='Check microphone access or type a transcript.'
  speech.onend=()=>{speech=null;btn.textContent='Test mic'}
  try{speech.start();btn.textContent='Stop';line.textContent='Listening…'}
  catch{stopTest();line.textContent='Could not start speech recognition.'}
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
