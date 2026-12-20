import {evaluate} from './clock.js'
import {bear,colors,i} from './art.js'
import {prefs} from './beat.js'
import {preloadVoice} from './speech.js'
import {race,release,connect,checkSetup} from './run.js'
import {watch,publishClip} from './film.js'
import {compare} from './clock.js'
export const $=s=>document.querySelector(s),main=$('main'),dialog=$('dialog')
export const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const sec=t=>(t/1000).toFixed(1)+'s'
export const avatar=(p,m=0)=>bear(colors[p?.avatar]||'#fff4da',m)
const code=location.pathname.split('/')[2]
let toastTimer,selected,previewGame,target,me,local
export function toast(msg){
 $('#toast').textContent=msg;clearTimeout(toastTimer)
 toastTimer=setTimeout(()=>$('#toast').textContent='',3400)
}
export async function api(op,b={}){
 const resp=await fetch('/api/run-'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)})
 const v=await resp.json()
 if(!resp.ok)throw Error(v.error)
 return v
}
export function popup(html){
 dialog.className='';dialog.innerHTML='<button class="round close" aria-label="Close">'+i('close')+'</button>'+html
 $('.close').onclick=()=>dialog.close()
 dialog.showModal()
}
dialog.onclick=e=>{if(e.target===dialog&&e.offsetX<0)dialog.close()}
const logo='<a class="logo" href="/"><img src="/paw.svg" alt="">beargo<span>.</span></a>'
export function layout(content){
 document.body.className=''
 main.innerHTML=`<header>${logo}<nav>
 <button id="help" aria-label="How to play">${i('question')}<span>How to play</span></button>
 <button class="round" id="sound" aria-label="Toggle sound">${i(prefs.music||prefs.sound?'sound':'mute')}</button>
 <button class="round user" id="user" aria-label="Your profile">${bear('#fff5d8',1)}</button></nav></header>${content}
 <footer>beargo. <span>For the group chat.</span><a href="/admin">Studio ↗</a><button id="privacy">Privacy</button></footer>`
 $('#help').onclick=()=>popup('<h2>Beat my time</h2><h3>Say what you see.</h3><p>Turn on your camera and microphone. Everyone gets the same clues in the same order. You have up to 30 seconds. Keep guessing or say “pass” for a two-second penalty.</p><h3>Accuracy first.</h3><p>More right answers wins. Tied? Faster time wins. Play once per edition, then open any friend’s link to compare and unlock their shared replay.</p>')
 $('#sound').onclick=()=>{
  popup('<h2>Game audio</h2><p>Clue audio always follows your device volume.</p><label class="option"><input type="checkbox" id="music">Music</label><label class="option"><input type="checkbox" id="effects">Sound effects</label>')
  for(const [s,k] of [['#music','music'],['#effects','sound']]){
   $(s).checked=prefs[k]
   $(s).onchange=()=>{prefs[k]=$(s).checked;localStorage[k]=prefs[k]?'on':'off';$('#sound').innerHTML=i(prefs.music||prefs.sound?'sound':'mute')}
  }
 }
 $('#user').onclick=()=>{
  popup(`<h2>Your bear</h2><label>Display name<input id="profileName" maxlength="18" value="${esc(localStorage.player||'')}"></label><button class="btn" id="save">Save name</button><p>This browser remembers your scores. Opening a link in another browser starts a different guest.</p>`)
  $('#save').onclick=()=>{localStorage.player=$('#profileName').value.trim();if($('#handle'))$('#handle').value=localStorage.player;dialog.close()}
 }
 $('#privacy').onclick=()=>popup('<h2>Privacy</h2><p>Your score is private until you enable your personal link. Anyone with it can see your shared photo, score and nickname. Use a nickname. A browser cookie identifies your runs. We count invitation opens and replay starts by guest and edition for Studio analytics.</p><p>Beargo sends short microphone clips to DeepInfra Whisper Large V3 for English transcription during mic checks and gameplay. Beargo does not store those request clips. Our server saves scores and accepted answers. Replay sharing is optional. People with your link can watch it after completing this edition. Replays expire after seven days. Shared portraits remain until you remove them. Remove yours from your result page.</p><p>Your saved scorecard includes your shared portrait if enabled. Other people may still capture their screens.</p>')
 scrollTo(0,0)
}
const previewId=new URLSearchParams(location.search).get('preview')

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
  return setup({...selected,title:previewGame.title||'Studio preview',theme:previewGame.theme})
 }
 const {games,recent,upcoming}=await api('feed'),lead=games[0]
 if(lead){selected=lead;theme()}
 layout(`<section class="billboard ${lead?.theme||'violet'}">
 <div class="words">
 <div class="eyebrow"><em></em> ${lead?lead.date?'TODAY’S DROP':'OPEN CHALLENGE':'BETWEEN DROPS'}</div>
 <h1 class="${lead?.title.length>18?'long':''}">${lead?esc(lead.title):'No drops <br>yet<span>.</span>'}</h1>
 <p>${lead?esc(lead.teaser)||'One run. 30 seconds. Send your time to the group chat.':upcoming?'Next game on '+new Date(upcoming+'T12:00:00Z').toLocaleDateString('en-US',{month:'long',day:'numeric',timeZone:'UTC'})+'. Bring the group chat.':'When the next game drops, bring your group chat.'}</p>
 ${lead?`<div class="format">${lead.count} clues &nbsp; / &nbsp; ${types(lead)}</div><button class="btn" data-game="0">${i('play')} ${lead.played?'View my run':'Play now'}</button>`:'<button class="btn" id="rules">How it works '+i('next')+'</button>'}
 </div>
 <div class="heroSticker ${lead?.cover?'photo':''}">${art(lead)}${stickers}<span class="tape">${lead?'BEAT ME':'BRB'}</span></div></section>
 ${games.length>1?'<div class="section"><h2>More drops</h2></div><div class="feed">'+games.slice(1).map((g,k)=>`<button data-game="${k+1}" class="post ${g.theme}"><div>${art(g)}<span>${i('play')}</span></div><strong>${esc(g.title)}</strong><small>${g.count} clues · ${types(g)}</small></button>`).join('')+'</div>':''}
 ${recent.length?'<div class="recent"><h2>Your runs</h2>'+recent.map(x=>`<a class="line" href="/p/${x.id}">${i('play')} ${esc(x.title)} <b>${x.correct}/${x.count} · ${sec(x.score)}</b>${i('next')}</a>`).join('')+'</div>':''}`)
 if($('#rules'))$('#rules').onclick=()=>$('#help').click()
 document.querySelectorAll('[data-game]').forEach(b=>b.onclick=()=>{
  selected=games[b.dataset.game]
  if(selected.played)location.href='/p/'+selected.played
  else if(selected.spent)toast('Already started. Return to your original tab.');else setup(selected)
 })
}

function face(user){
 return user?.photo?'<img alt="" src="'+user.photo+'">':avatar(user,2)
}
function theme(){
 document.body.dataset.theme=selected.theme
 document.body.style.removeProperty('--accent')
}
const metric=user=>user.correct+'/'+selected.count+' · '+sec(user.score)
function invite(info){
 selected=info.game;me=info.me
 target=info.target.id===me?.id?null:info.target
 if(me)return results()
 const can=info.live&&!info.spent
 layout(`<article class="ticket">
 <div class="portraitXL">${face(target)}<b>${esc(target.name)}</b></div>
 <section><span class="edition">${esc(selected.title)}</span>
 <h1>${sec(target.score)}</h1><p>${target.correct}/${selected.count} correct · ${target.mode==='voice'?'Voice':'Keyboard'}</p>
 <button class="btn" id="beat">${can?'Beat '+esc(target.name):'Browse drops'} ${i('next')}</button>
 <small>${!can?info.spent?'Attempt already started':'This edition has closed':target.video?'Play to unlock their replay':'Same clues. One shot.'}</small></section></article>`)
 theme()
 $('#beat').onclick=()=>can?setup(selected):location.assign('/')
}
function setup(g){
 selected=g
 layout(`<article class="sheet warm">
 <a class="back" href="${location.pathname}">${i('back')} Back</a>
 <div class="cam">${mark}<video id="self" playsinline muted autoplay hidden></video></div>
 <h2>${esc(g.title)}</h2>
 <p>${g.count} clues · 30s max</p>
 ${target?`<div class="goal">${face(target)}<span>Beat ${esc(target.name)}</span><b>${metric(target)}</b></div>`:''}
 <p id="ruleset">Say your answer. “Pass” adds 2s. ${g.types.some(t=>t==='audio'||t==='video')?'Use headphones.':''}</p>
 <input id="handle" maxlength="18" aria-label="Nickname" placeholder="Your nickname" value="${esc(localStorage.player)}">
 <div class="setup">
  <div id="soundcheck" aria-hidden="true" hidden></div>
  <p id="message" role="status" aria-live="polite"></p>
  <button class="btn" id="enable">${i('camera')} Enable camera &amp; mic</button>
  <button class="btn" id="start" hidden>Start game ${i('play')}</button>
  <small id="hint">Say “Ready” to start. Short speech clips go to DeepInfra for transcription. Your replay stays private until you share it.</small>
  <button id="cancelSetup" hidden>Cancel setup</button>
  <small id="diagnostic" hidden></small>
 </div></article>`)
 theme()
 preloadVoice().catch(()=>{})
 const v=$('#self'),enable=$('#enable'),btn=$('#start'),meter=$('#soundcheck'),hint=$('#hint'),cancel=$('#cancelSetup'),diagnostic=$('#diagnostic')
 const notice=hint.textContent
 const message=s=>$('#message').textContent=s
 let ready=false,busy=false
 const bars=Array.from({length:23},()=>meter.appendChild(document.createElement('i')))
 const levels=Array(23).fill(0)
 function level(power){
  if(meter.hidden)hint.textContent='Mic live · Short speech clips go to DeepInfra.'
  meter.hidden=false
  levels.shift();levels.push(power)
  bars.forEach((bar,j)=>bar.style.height=(4+28*levels[j])+'px')
 }
 function reset(err){
  release();ready=false;busy=false;btn.disabled=false;levels.fill(0)
  v.hidden=true;enable.hidden=false;enable.disabled=false;btn.hidden=cancel.hidden=meter.hidden=true
  diagnostic.hidden=!err;hint.textContent=notice
  enable.textContent=err?'Try again':'Enable camera & mic'
  message('')
  if(!err)return
  const stage=err.stage||err.name||'capture'
  const denied=['NotAllowedError','SecurityError','permission'].includes(stage)
  const hardware=['NotFoundError','NotReadableError','OverconstrainedError','AbortError'].includes(stage)
  message(denied?'Camera & mic access needed':hardware?'Couldn’t open camera and mic':err.message||'Setup interrupted.')
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)
  const chrome=/CriOS/.test(navigator.userAgent)
  if(denied)hint.textContent=apple&&chrome?'In iPhone Settings → Apps → Chrome, allow Camera and Microphone. Check site permissions in Chrome, then retry. You can also open this link in Safari.':'Allow camera and microphone in your browser’s site settings and device settings. If you’re in another app, open this link directly in your browser.'
  else if(hardware)hint.textContent='Close other camera or call apps and try again. Use a browser with camera and microphone access.'
  else if(apple&&chrome&&stage!=='transcription')hint.textContent='Check Camera and Microphone under Settings → Apps → Chrome, or open in Safari.'
  diagnostic.textContent='Setup · '+stage
  console.warn('Beargo setup',stage)
  try{sessionStorage.setItem('beargoSetupFailure',JSON.stringify({stage,at:Date.now()}))}catch{}
 }
 enable.onclick=()=>{
  if(busy||enable.disabled)return
  enable.disabled=true;enable.hidden=true;cancel.hidden=false;diagnostic.hidden=true
  message('Opening camera & mic…')
  hint.textContent='Allow both permissions. Short speech clips go to DeepInfra for transcription.'
  connect({photoVideo:v,edition:g.id,preview:previewId,status:message,level,reset,
   verified(command){
    ready=true;btn.hidden=false
    message('Mic connected')
    hint.textContent='Say “Ready” or tap Start game.'
    if(command&&!dialog.open&&!document.hidden)start()
   }})
 }
 cancel.onclick=()=>reset()
 addEventListener('pageshow',event=>{if(event.persisted&&v.isConnected&&!busy)reset()})
 const start=async()=>{
  if(busy||dialog.open||!ready)return
  if(!checkSetup()||!v.videoWidth)return reset(new Error('Camera or mic interrupted. Try again.'))
  busy=true;btn.disabled=true;cancel.hidden=true
  message('You’re in!')
  const name=$('#handle').value.trim()||'Bear'
  try{localStorage.player=name}catch{}
  const prepare=()=>previewId?{cards:previewGame.cards,preview:previewId}:api('begin',{edition:g.id,name,mode:'voice'})
  try{
   const play=await race({root:main,photoVideo:v,prepare,target,esc,face})
   if(!play)return
   local=play
   if(previewId){
    const test=evaluate(previewGame.cards,play.events)
    me={name,mode:play.mode,correct:test.correct,score:test.score,photo:play.photo,id:'preview'}
    layout(`<article class="recap"><span class="edition">Studio preview</span><h2>${esc(selected.title)}</h2>
     <div class="scoreblock"><div class="meface">${face(me)}</div><div><h1>${sec(me.score)}</h1><b>${me.correct}/${g.count} correct · ${me.mode}</b></div></div>
     <div class="labReport"><b>Speech check · Whisper Large V3</b><small>Heard guesses and request times</small>
     ${play.events.map((event,k)=>{
      const attempts=play.diagnostics.filter(d=>d.clue===k+1)
      return '<div><strong>'+(k+1)+'. '+esc(previewGame.cards[k].answers[0])+'</strong>'+attempts.map(d=>'<p>“'+esc(d.heard||'…')+'” · '+esc(d.method)+' · '+d.ms+' ms</p>').join('')+(event.action==='timeout'?'<p>Timed out</p>':!attempts.length?'<p>Passed</p>':'')+'</div>'
     }).join('')}</div>
     <button id="cardPreview"  class="btn">Preview scorecard</button><button id="again" class="line">Play again</button></article>`)
    $('#cardPreview').onclick=()=>poster(true)
    $('#again').onclick=()=>location.reload()
    return
   }
   await finish()
  }catch(err){release();failure(err)}
 }
 btn.onclick=start
}
async function finish(){
 try{
  me=await api('complete',{id:local.id,events:local.events})
  history.replaceState(null,'','/p/'+me.id)
  results()
 }catch(err){
  layout('<article class="sheet"><h2>Save your run</h2><p>'+esc(err.message)+'</p><button class="btn" id="retry">Retry</button></article>')
  $('#retry').onclick=finish
 }
}
const own=()=>({...me,photo:local?.photo||me.photo})
function results(){
 const diff=target?compare(me,target):0
 const same=me.mode===target?.mode
 const head=target?(same?(diff>0?'You beat '+esc(target.name)+'!':diff<0?'They got you.':'Dead even.'):'Two ways to play.'):(me.correct===selected.count?'Clean sweep.':me.score>=30000?'Time’s up.':'That’s a wrap.')
 const reason=target&&same&&diff?(me.correct===target.correct?sec(Math.abs(me.score-target.score))+(diff>0?' faster':' slower'):Math.abs(me.correct-target.correct)+(diff>0?' more correct':' fewer correct')):''
 layout(`<article class="recap">
 <span class="edition">${esc(selected.title)}</span>
 <h2>${head}</h2>
 <div class="scoreblock"><div class="meface">${face(own())}</div><div><h1>${sec(me.score)}</h1><b>${me.correct}/${selected.count} correct · ${me.mode}</b></div></div>
 ${target?`<div class="goal">${face(target)} <span>${esc(target.name)} · ${target.mode}</span><b>${metric(target)}</b></div><p>${same?reason:'Voice and keyboard runs aren’t ranked against each other.'}</p>`:''}
 <button class="btn" id="send">Share my time ${i('share')}</button>
 ${target?.video?'<button class="line" id="friend">'+i('play')+' Watch '+esc(target.name)+'’s run '+i('next')+'</button>':''}
 <button class="line" id="own">${i('play')} ${local?.clip||me.video?'Watch my run':'Replay my clues'} ${i('next')}</button>
 <details class="breakdown"><summary>Answer sheet</summary><div></div></details>
 ${me.shared?'<button class="alternate" id="remove">Make private & delete shared media</button>':'<small>Private until you share</small>'}
 </article>`)
 theme()
 $('#own').onclick=()=>watch(own(),local?.clip,api,esc,face)
 if($('#friend'))$('#friend').onclick=()=>watch(target,null,api,esc,face)
 $('.breakdown').ontoggle=async e=>{
  const box=e.currentTarget.querySelector('div')
  if(!e.currentTarget.open||box.childElementCount)return
  try{
   const {cards,rows}=await api('view',{id:me.id})
   box.innerHTML=rows.map((r,j)=>'<p><b>'+(j+1)+'. '+esc(cards[j].answers[0])+'</b> · '+(r.ok?'✓':r.pass?'Pass':'Time')+' · '+sec(r.cost)+(cards[j].after?'<br>'+esc(cards[j].after):'')+'</p>').join('')
  }catch(err){box.textContent=err.message}
 }
 $('#send').onclick=share
 if($('#remove'))$('#remove').onclick=async()=>{
  if(!confirm('Turn off this link and delete your uploaded portrait and replay?'))return
  me=await api('visibility',{id:me.id,shared:false});results()
 }
}
function share(){
 popup(`<h2>Share my time</h2>
 <p>Anyone with your link sees your nickname, time and score.</p>
 ${own().photo?`<label class="option"><input id="portrait" type="checkbox" ${me.photo?'checked':''}> Include my setup photo</label>`:''}
 ${local?.clip||me.video?`<label class="option"><input id="film" type="checkbox" ${me.video?'checked':''}> Share my ${local?.clip?.type.startsWith('audio')?'audio':'recorded'} replay</label><small>Available for 7 days to link holders who finish this edition. They can save what they see.</small>`:''}
 <button class="btn" id="publish">Get my link</button><small id="error"></small>`)
 $('#publish').onclick=async ev=>{
  const btn=ev.currentTarget,portrait=$('#portrait')?.checked,film=$('#film')?.checked
  btn.disabled=true
  try{
   me=await api('visibility',{id:me.id,shared:true,photo:portrait?(local?.photo||true):null,clearVideo:!film})
   if(film&&!me.video&&local?.clip)me=await publishClip(me.id,local.clip,api,s=>btn.textContent=s)
   results()
   const url=location.origin+'/p/'+me.id,text=me.name+' · '+metric(me)+' · '+selected.title+' — Beat my time!'
   popup(`<h2>Send it.</h2><p>${esc(text)}</p><input id="url" readonly value="${url}"><button class="btn" id="copy">Copy link</button>
   ${navigator.share?'<button class="line" id="native">Share to chat '+i('share')+'</button>':''}<button class="line" id="poster">Save scorecard ${i('save')}</button>`)
   $('#copy').onclick=async()=>{try{await navigator.clipboard.writeText(url);$('#copy').textContent='Copied!'}catch{$('#url').select()}}
   if($('#native'))$('#native').onclick=()=>navigator.share({title:'beargo.',text,url}).catch(()=>{})
   $('#poster').onclick=poster
  }catch(err){results();btn.disabled=false;btn.textContent='Try again';$('#error').textContent=err.message}
 }
}
async function poster(preview=false){
 const c=document.createElement('canvas');c.width=1080;c.height=1920
 const g=c.getContext('2d')
 const bg=g.createLinearGradient(0,0,850,1920);bg.addColorStop(0,'#521aff');bg.addColorStop(1,'#fa18cc')
 g.fillStyle=bg;g.fillRect(0,0,1080,1920)
 const write=(s,y,h,col)=>{g.fillStyle=col;g.textAlign='center';g.font='700 '+h+'px Pop';g.fillText(s,540,y,960)}
 const accent=getComputedStyle(document.body).getPropertyValue('--accent').trim()||'#d0ff44'
 write('beargo.',216,128,'white')
 const img=new Image();img.src=me.photo||'/king.png';await img.decode()
 g.save();g.beginPath();g.arc(540,674,377,0,2*Math.PI);g.fillStyle='white';g.fill();g.clip();g.drawImage(img,163,297,754,754);g.restore()
 write(me.name,1165,94,'white');write(sec(me.score),1425,252,accent)
 write(me.correct+'/'+selected.count+' correct · '+me.mode,1530,59,'white')
 write(selected.title,1685,76,'white');write('BEAT MY TIME ↗',1810,65,accent)
 if(preview===true)return popup('<img alt="Scorecard preview" style="width:100%" src="'+c.toDataURL()+'">')
 const a=document.createElement('a');a.href=c.toDataURL();a.download='beargo-'+me.id+'.png';a.click()
}
function failure(err){layout('<article class="sheet"><h2>Hold up.</h2><p>'+esc(err.message)+'</p><a class="btn" href="/">Go home</a></article>')}
if(code)api('invite',{id:code}).then(invite).catch(failure)
else home().catch(failure)
