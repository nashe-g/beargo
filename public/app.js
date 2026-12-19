import {bear,crown,colors,i} from './art.js'
import {play,replay,release} from './duel.js'
export const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog')
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const sec=t=>(t/1000).toFixed(1)+'s'
export const avatar=(p,m=0)=>bear(colors[p?.avatar]||'#fff4da',m)
const code=location.pathname.split('/')[2]
let sound=localStorage.sound!=='off',ctx,toastTimer,room,kind=-1
export function beep(freq=440){
 if(!sound||!window.AudioContext)return
 ctx??=new AudioContext()
 const osc=ctx.createOscillator(),g=ctx.createGain()
 osc.frequency.value=freq;g.gain.value=.038
 osc.connect(g);g.connect(ctx.destination)
 g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.13)
 osc.start();osc.stop(ctx.currentTime+.14)
}
export function toast(msg){
 $('#toast').textContent=msg;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#toast').textContent='',3400)
}
export async function api(op,b={}){
 const resp=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:room?.id||code,...b})})
 const v=await resp.json()
 if(!resp.ok)throw Error(v.error)
 return v
}
export function popup(html){
 dialog.innerHTML='<button class="round close" aria-label="Close">'+i('close')+'</button>'+html
 $('.close').onclick=()=>dialog.close()
 dialog.showModal()
}
dialog.onclick=e=>{if(e.target===dialog&&e.offsetX<0)dialog.close()}
const logo='<a class="logo" href="/"><img src="/paw.svg" alt="">beargo<span>.</span></a>'
export function layout(content){
 document.body.className=''
 main.innerHTML=`<header>${logo}<nav>
 <button id="help" aria-label="How to play">${i('question')}<span>How to play</span></button>
 <button class="round" id="sound" aria-label="Toggle sound">${i(sound?'sound':'mute')}</button>
 <button class="round user" id="user" aria-label="Your profile">${bear('#fff5d8',1)}</button></nav></header>${content}
 <footer>beargo. <span>For the group chat.</span><a href="/admin">Studio ↗</a><button id="privacy">Privacy</button></footer>`
 $('#help').onclick=()=>popup(`<h2>King of the chat</h2><h3>01. Name it fast</h3><p>Watch, read or listen. Say the answer or type it. Keep guessing until the timer runs out. A pass costs the full clue time.</p><h3>02. Race the champion</h3><p>Their recorded face freezes when they start speaking. You’ll see their time when you finish the clue. Longer games reveal the lead at two checkpoints.</p><h3>03. Pass the crown</h3><p>Lowest total time wins. Ties favor the champion. Share the same link for 24 hours. One try per browser per challenge.</p>`)
 $('#sound').onclick=e=>{sound=!sound;localStorage.sound=sound?'on':'off';e.currentTarget.innerHTML=i(sound?'sound':'mute');beep()}
 $('#user').onclick=()=>{
  popup(`<h2>Your bear</h2><label>Display name<input id="handle" maxlength="18" value="${esc(localStorage.player||'')}"></label><button class="btn" id="save">Save name</button><p>This browser remembers your scores. Opening a link in another browser starts a different guest.</p>`)
  $('#save').onclick=()=>{localStorage.player=$('#handle').value.trim();dialog.close()}
 }
 $('#privacy').onclick=()=>popup('<h2>Privacy</h2><p>Links are unlisted. Anyone with a link can join and see player names and scores. Use a nickname. A browser cookie identifies your runs.</p><p>Voice recognition may send audio to your browser provider. Our server saves scores and accepted answers. Optional reaction photos and audio clips are available to opponents and expire after seven days. Remove yours from your result page.</p><p>Sharing a poster includes scores and names only. Other people may still capture their screens.</p>')
 scrollTo(0,0)
}
const previewId=new URLSearchParams(location.search).get('preview')
let selected,previewGame
const mark='<img class="king" src="/king.png" alt="">'
const sparkle='<svg class="spark" viewBox="0 0 80 80"><path fill="currentColor" d="M40 0Q41 38 80 40Q42 42 40 80Q38 42 0 40Q38 38 40 0"/></svg>'
const types=g=>g.types.map(t=>({image:'Photo',audio:'Audio',video:'Video',text:'Text'})[t]).join(' + ')
const stickers=`<span class="orb">✳</span><span class="sketch">${sparkle}${sparkle}</span><span class="bubble">?!</span>`
function art(g){return g?.cover?`<img class="cover" src="/asset/${g.cover}" alt="">`:mark}
async function home(){
 if(previewId){
  const resp=await fetch('/studio/preview',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify({id:previewId})})
  previewGame=await resp.json()
  if(!resp.ok)throw Error(previewGame.error)
  selected={count:previewGame.cards.length,types:previewGame.cards.map(q=>q.type),cover:previewGame.cover}
  return setup(-2,previewGame.title||'Studio preview')
 }
 const {games,recent,upcoming}=await api('home'),lead=games[0]
 layout(`<section class="billboard ${lead?.theme||'violet'}">
 <div class="words">
 <div class="eyebrow"><em></em> ${lead?lead.date?'TODAY’S DROP':'OPEN CHALLENGE':'BETWEEN DROPS'}</div>
 <h1 class="${lead?.title.length>18?'long':''}">${lead?esc(lead.title):'No drops <br>yet<span>.</span>'}</h1>
 <p>${lead?esc(lead.teaser)||'Set the time. Drop the link. See who takes your crown.':upcoming?'Next game on '+new Date(upcoming+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})+'. Bring the group chat.':'When the next game drops, bring your group chat.'}</p>
 ${lead?`<div class="format">${lead.count} clues &nbsp; / &nbsp; ${types(lead)}</div><button class="btn" data-game="0">${i('play')} ${lead.played?'View my run':'Play now'}</button>`:'<button class="btn" id="rules">How it works '+i('next')+'</button>'}
 </div>
 <div class="heroSticker ${lead?.cover?'photo':''}">${art(lead)}${stickers}<span class="tape">${lead?'BEAT ME':'BRB'}</span></div></section>
 ${games.length>1?'<div class="section"><h2>More drops</h2></div><div class="feed">'+games.slice(1).map((g,k)=>`<button data-game="${k+1}" class="post ${g.theme}"><div>${art(g)}<span>${i('play')}</span></div><strong>${esc(g.title)}</strong><small>${g.count} clues · ${types(g)}</small></button>`).join('')+'</div>':''}
 ${recent.length?'<div class="recent"><h2>Your chats</h2>'+recent.map(x=>`<a class="line" href="/c/${x.id}">${x.crown?crown:i('again')} ${esc(x.title)} <b>${sec(x.score)}</b>${i('next')}</a>`).join('')+'</div>':''}`)
 if($('#rules'))$('#rules').onclick=()=>$('#help').click()
 document.querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>{
  selected=games[b.dataset.game]
  if(selected.played)location.href='/c/'+selected.played
  else setup(selected.id,selected.title)
 })
}
function challenge(){
 const p=room.champ,closed=room.expired||room.abandoned,reuse=room.dailyScore!=null
 layout(`<article class="sheet intro"><div class="badge">${esc(room.title)}</div>
 <div class="portrait">${crown}${avatar(p,2)}</div>
 <h1>${closed?'Round closed':'Can you beat '+esc(p.name)+'?'}</h1>
 <p>${room.callout?'“'+esc(room.callout)+'”<br>':''}${room.defenses} defenses · ${room.count} clues · ${types(room)}</p>
 <button class="btn" id="accept">${closed?'Browse drops':reuse?'Enter my '+sec(room.dailyScore)+' run':'Take the crown'} ${i('next')}</button>
 <small>${closed?'One try per link':reuse?'Reuse your daily score with an avatar. No recordings shared.':'Camera optional · One shot at the crown'}</small></article>`)
 $('#accept').onclick=async e=>{
  if(!closed&&reuse){
   e.currentTarget.disabled=true
   try{await api('reuse',{champ:p.id,name:localStorage.player||'Quick Bear'});await load()}catch(err){toast(err.message);await load()}
   return
  }
  if(closed){location.href='/';return}
  selected=room;setup(kind,room.title)
 }
}
function setup(k,title){
 kind=k
 layout(`<article class="sheet"><a href="${code&&room?location.pathname:'/'}" class="back">${i('back')} Back</a>
 <div class="tinyart">${art(selected)}</div><h2>${esc(title)}</h2>
 <p>${selected.count} clues · Lowest time wins ${selected.types.some(t=>['audio','video'].includes(t))?'<br><small>Sound on · Headphones recommended</small>':''}</p>
 <label>Your nickname<input id="name" value="${esc(localStorage.player||'')} " placeholder="Quick Bear" maxlength="18"></label>
 ${room||k===-2?'':'<label>Call out a friend <small>Optional</small><input id="challenge" maxlength="90" placeholder="Sam, you’re up."></label>'}
 <div class="modes"><button id="voice">${i('mic')} Voice</button><button id="typing">${i('keys')} Keyboard</button></div>
 <div id="detail"></div>
 <label class="option" ${k===-2?'style="display:none"':''}><input type="checkbox" id="camera">Share reaction photos with opponents</label>
 <video hidden id="preview" muted autoplay playsinline></video>
 <small>${k===-2?'Private playtest · No score saved':'Optional recordings expire in 7 days.'}</small>
 <button class="btn" id="start">Continue ${i('next')}</button><p id="err" role="alert"></p></article>`)
 $('#name').value=localStorage.player||''
 let voice=false,cam
 const choose=v=>{
  voice=v
  $('#voice').classList.toggle('active',v);$('#typing').classList.toggle('active',!v)
  $('#detail').innerHTML=v?'<small>Practice one word first. Your browser may process speech online.</small><label class="option"><input id="audio" type="checkbox">Share answer audio in duel replays</label>':'<small>Type the answer. Correct guesses submit automatically.</small>'
  if(k===-2&&$('#audio'))$('#audio').parentElement.style.display='none'
  $('#start').innerHTML=(v?'Test my mic':'I’m ready')+i('next')
 }
 $('#voice').onclick=()=>{if(!window.SpeechRecognition&&!window.webkitSpeechRecognition)return toast('Voice unavailable here. Try Chrome or keyboard.');choose(true)}
 $('#typing').onclick=()=>choose(false)
 choose(!!(window.SpeechRecognition||window.webkitSpeechRecognition)&&!!navigator.mediaDevices&&localStorage.input!=='keys')
 $('#camera').onchange=async e=>{
  if(!e.target.checked){cam?.getTracks().forEach(t=>t.stop());cam=null;$('#preview').hidden=true;return}
  try{
   cam=await navigator.mediaDevices.getUserMedia({video:{width:320,height:320,facingMode:'user'}})
   if(!e.target.checked){cam.getTracks().forEach(t=>t.stop());cam=null;return}
   $('#preview').srcObject=cam;$('#preview').hidden=false
  }catch{toast('Camera unavailable. Your bear can play.');e.target.checked=false}
 }
 $('#start').onclick=async e=>{
  e.currentTarget.disabled=true
  if(!voice){
   const trigger=document.createElement('input')
   trigger.id='keyTrigger';trigger.placeholder='Type here'
   trigger.style.cssText='position:fixed;bottom:0;left:0;opacity:0;width:2px'
   document.body.append(trigger)
   trigger.focus()
  }
  const name=$('#name').value.trim()||'Quick Bear',callout=$('#challenge')?.value||''
  localStorage.player=name;localStorage.input=voice?'voice':'keys'
  beep()
  const practice=k===-2
  const prepare=async()=>{
   if(practice)return {questions:previewGame.cards,avatar:0}
   if(!room){
    room=await api('create',{kind:k,callout})
    room.title=title
   }
   const session=await api('start',{name,champ:room.champ?.id})
   history.replaceState(null,'','/c/'+room.id)
   return session
  }
  try{await play({name,title,opp:room?.champ,voice,cam,audio:$('#audio')?.checked,prepare,complete:practice?practiceFinish:complete})}
  catch(err){release();layout(`<article class="sheet"><h2>Time out</h2><p>${esc(err.message)}</p><a class="btn" href="${location.pathname}">Return</a></article>`)}
 }
}
function practiceFinish(rows){
 release()
 layout(`<article class="sheet"><h2>Playtest complete</h2><p>${rows.filter(x=>x.ok).length} / ${rows.length} correct · ${sec(rows.reduce((sum,r)=>sum+r.time,0))}</p><button class="btn" id="again">Try again</button><a href="/admin">Studio</a></article>`)
 $('#again').onclick=()=>location.reload()
}
async function saveReactions(media){
 const cfg=await api('config')
 if(!cfg.blob)return api('upload',{media})
 const {upload}=await import('./blob-client.js')
 const body=JSON.stringify(media)
 const blob=await upload('reactions/'+(room?.id||code),new Blob([body],{type:'application/json'}),{
  access:cfg.access,handleUploadUrl:'/api/blob',contentType:'application/json',
  multipart:body.length>4*1024*1024,clientPayload:JSON.stringify({kind:'reaction'})
 })
 return api('upload',{url:blob.url})
}
async function complete(rows,media){
 release()
 main.innerHTML='<div class="center"><h2>Checking the clock…</h2></div>'
 try{
  await api('finish',{rows})
  if(media)try{await saveReactions(media)}catch{toast('Score saved. Could not save reactions.')}
  await load()
 }catch(err){
  main.innerHTML=`<article class="sheet"><p>${esc(err.message)}</p><button class="btn" id="retry">Retry saving</button></article>`
  $('#retry').onclick=()=>complete(rows,media)
 }
}
function share(){
 const url=location.href,champ=room.champ
 popup(`<h2>Pass it on</h2><p>The same link always leads to the reigning champion. Anyone with it can join.</p><input readonly value="${esc(url)}"><button class="btn" id="copy">Copy link ${i('share')}</button>
 ${navigator.share?'<button class="line" id="native">Send to chat '+i('next')+'</button>':''}<button class="line" id="poster">Save crown poster ${i('save')}</button>`)
 $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('#copy').textContent='Link copied!'}catch{$('dialog input').select();toast('Select and copy this link')}}
 if($('#native'))$('#native').onclick=()=>navigator.share({title:'beargo.',text:'Can you beat '+champ.name+' at '+room.title+'?',url}).catch(()=>{})
 $('#poster').onclick=async()=>{
  const canvas=document.createElement('canvas'),g=canvas.getContext('2d')
  canvas.width=1080;canvas.height=1920
  g.fillStyle='#9427ff';g.fillRect(0,0,1080,1920)
  const img=new Image();img.src='/king.png';await img.decode();g.drawImage(img,115,310,850,850)
  g.fillStyle='#100b16';g.fillRect(0,1179,1080,800);g.textAlign='center'
  const text=(s,y,z,c)=>{g.font=z+'px Pop';g.fillStyle=c;g.fillText(s,540,y,950)}
  text('beargo.',235,138,'#100b16');text(room.title,1310,74,'#fffaf0')
  text(champ.name,1480,134,'#c4ff68');text(sec(room.history[0].score)+'  /  '+room.defenses+' defenses',1590,58,'#fffaf0')
  text('Can you take the crown?',1760,63,'#ffda49')
  const a=document.createElement('a');a.href=canvas.toDataURL();a.download='beargo.png';a.click()
 }
}
async function result(){
 const data=await api('result'),{me,other,receipt,duels}=data
 const champ=me.id===room.champ.id
 const margin=other?other.score-me.score:0
 const moments=other?me.rows.map((r,k)=>({k,swing:Math.abs(other.rows[k].time-r.time),both:!r.ok&&!other.rows[k].ok})).sort((a,b)=>b.swing-a.swing):[]
 const best=moments.find(m=>m.both)||moments[0]
 const headline=!other?'You set the time':margin===0?'Dead even!':margin>0?receipt.won?'You took the crown!':'You beat '+esc(other.name):(margin>=-1000?'So close!':'Crown defended.')
 layout(`<article class="sheet end"><div class="badge">${esc(room.title)}</div>
 <div class="duet">${[me,other].filter(Boolean).map((p,j)=>`<div><div class="portrait">${(j?margin<=0:!other||margin>0)?crown:''}${avatar(p,2)}</div><b>${esc(p.name)}</b><h2>${sec(p.score)}</h2></div>`).join('')}</div>
 <h1>${headline}</h1><p>${other?(margin===0?'Champion wins ties.':sec(Math.abs(margin))+(margin>0?' faster.':' behind.')):''}
 ${room.expired?'Round closed.':champ?'You hold the crown.':esc(room.champ.name)+' holds the crown.'}</p>
 <button class="btn" id="send">${room.expired?'Share results':champ?'Defend my crown':'Share challenge'} ${i('share')}</button>
 ${best?`<button id="moment"><span>Q${best.k+1}</span>${best.both?'Both blanked. Roll it back.':best.swing?sec(best.swing)+' swing. Watch it.':'Photo finish. Replay it.'}${i('play')}</button>`:''}
 <div id="stickers"></div>
 <button class="line" id="watch">${i('play')} ${other?'Watch our duel':'Replay my run'}${i('next')}</button>
 <button class="line" id="fresh">${i('again')} See more drops ${i('next')}</button>
 <details ${duels.length?'open':''}><summary>Challengers · ${duels.length}</summary>${duels.map(d=>`<button class="line" data-duel="${d.id}">${i('play')}${esc(d.name)} <b>${sec(d.score)}</b></button>`).join('')||'No challengers yet.'}</details>
 <details><summary>Crown history</summary>${room.history.map(r=>`<div class="line">${crown} ${esc(r.name)}<b>${sec(r.score)}</b></div>`).join('')}</details>
 ${me.hasMedia?'<button id="erase">Delete my reaction media</button>':''}</article>`)
 if(best)$('#moment').onclick=()=>replay(data,null,result,best.k)
 const reactions=['NO WAY','too easy','run it back','I froze','GG']
 function stamps(items){
  $('#stickers').innerHTML='<small>Leave a sticker for the chat</small><div>'+reactions.map((x,j)=>'<button data-stamp="'+j+'">'+x+'</button>').join('')+'</div><div class="notes">'+items.map(x=>'<span>'+esc(x.name)+' · '+reactions[x.stamp]+'</span>').join('')+'</div>'
  document.querySelectorAll('[data-stamp]').forEach(b=>b.onclick=async()=>{stamps(await api('stamp',{stamp:Number(b.dataset.stamp)}));beep(610)})
 }
 stamps(data.stamps)
 $('#send').onclick=share
 $('#fresh').onclick=()=>location.href='/'
 $('#watch').onclick=()=>replay(data,null,result)
 document.querySelectorAll('[data-duel]').forEach(el=>el.onclick=async()=>replay(await api('result',{defense:el.dataset.duel}),el.dataset.duel,result))
 if($('#erase'))$('#erase').onclick=async()=>{if(confirm('Permanently remove your camera and audio from this challenge?')){await api('delete');result()}}
}
async function load(){
 if(!code&&!room)return home()
 room=await api('room');kind=room.kind
 if(room.done)return result()
 if(room.mine)room.abandoned=true
 challenge()
}
load().catch(err=>layout('<article class="sheet"><h2>Oops!</h2><p>'+esc(err.message)+'</p><a class="btn" href="/">Go home</a></article>'))
